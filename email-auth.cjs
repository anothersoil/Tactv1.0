const crypto=require('node:crypto');
const {createMailSender}=require('./mail-provider.cjs');
const CODE_MS=10*60*1000,COOLDOWN_MS=60000,SESSION_MS=24*60*60*1000,MAX_PENDING=500;
const PENDING_COOKIE='tact_email_pending',SESSION_COOKIE='tact_email_session';
function normalizeEmail(value){
 if(typeof value!=='string')return null;
 const email=value.trim().toLowerCase();
 if(email.length>254||!/^[-a-z0-9.!#$%&'*+/=?^_`{|}~]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(email))return null;
 const [local,domain]=email.split('@');
 if(local.length>64||local.startsWith('.')||local.endsWith('.')||local.includes('..')||domain.split('.').some(s=>!s||s.length>63||s.startsWith('-')||s.endsWith('-')))return null;
 return email;
}
function readCookie(req,name){const item=String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='));return item?item.slice(name.length+1):''}
function failure(code,status=400){return Object.assign(new Error(code),{code,status})}
async function readBody(req){
 if(!/^application\/json(?:;|$)/i.test(String(req.headers['content-type']||'')))throw failure('JSON_REQUIRED',415);
 if(Number(req.headers['content-length']||0)>2048){req.resume();throw failure('BODY_TOO_LARGE',413)}
 return new Promise((resolve,reject)=>{
  const chunks=[];let size=0,done=false;
  const finish=(error,data)=>{if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve(data)};
  const timer=setTimeout(()=>{finish(failure('REQUEST_TIMEOUT',408));req.resume()},10000);
  req.on('data',chunk=>{if(done)return;size+=chunk.length;if(size>2048){chunks.length=0;finish(failure('BODY_TOO_LARGE',413));return}chunks.push(chunk)});
  req.on('end',()=>{if(done)return;try{const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!data||typeof data!=='object'||Array.isArray(data))throw Error();finish(null,data)}catch{finish(failure('INVALID_JSON'))}});
  req.on('aborted',()=>finish(failure('REQUEST_ABORTED')));req.on('error',()=>finish(failure('REQUEST_ABORTED')));
 });
}
const MESSAGES={
 EMAIL_NOT_CONFIGURED:['邮箱登录尚未配置好，请先体验课程或联系老师。','Email sign-in is not set up yet. You can explore the lessons or contact your teacher.'],
 CLASS_LINK_REQUIRED:['请打开老师发来的完整课堂链接，再申请验证码。','Open your teacher’s full classroom link before requesting a code.'],
 INVALID_EMAIL:['请检查邮箱地址是否填写完整。','Please check your email address.'],
 CODE_INVALID:['验证码不正确，请检查邮件中的六位数字。','Incorrect code. Check the six digits in your email.'],
 CODE_EXPIRED:['验证码已过期、已使用或页面会话已失效，请重新发送。','The code has expired, was used, or the session has ended. Request a new code.'],
 CODE_LOCKED:['验证码输错次数过多，请重新申请。','Too many incorrect attempts. Request a new code.'],
 SEND_WAIT:['请等待一分钟后再申请验证码。','Wait one minute before requesting another code.'],
 MAIL_LIMIT:['今天的验证码发送次数已达到限制，请稍后再试；可以先体验课程。','The email sending limit has been reached. Try later, or explore the lessons.'],
 MAIL_UNAVAILABLE:['邮件暂时发送失败，请稍后重试，或联系老师检查发信设置。','The email could not be sent. Try later or ask your teacher to check email setup.'],
 AUTH_LIMIT:['操作过于频繁，请稍后再试。','Too many attempts. Please try again later.'],
 ORIGIN_DENIED:['请在课堂网页内完成邮箱验证。','Complete verification on the classroom website.'],
 INVALID_JSON:['请求格式有误，请刷新页面后重试。','Invalid request. Refresh the page and try again.'],
 AUTH_UNAVAILABLE:['邮箱服务暂时不可用，请稍后再试。','Email sign-in is temporarily unavailable. Try again later.']
};
function createEmailAuth(options={}){
 const env=options.env||process.env,now=options.now||Date.now;
 const configured=!!(env.BREVO_API_KEY&&normalizeEmail(env.EMAIL_FROM)&&env.AUTH_SESSION_SECRET?.length>=32);
 const secret=env.AUTH_SESSION_SECRET?.length>=32?env.AUTH_SESSION_SECRET:crypto.randomBytes(32);
 const deliver=options.deliver||createMailSender({...env,EMAIL_FROM:normalizeEmail(env.EMAIL_FROM)});
 const origin=env.PUBLIC_ORIGIN||env.RENDER_EXTERNAL_URL||'',secure=env.NODE_ENV==='production'||origin.startsWith('https:');
 const pending=new Map(),byEmail=new Map(),rates=new Map();let daily={start:now(),count:0};
 const dailyLimit=Math.max(1,Math.min(300,Number(env.EMAIL_DAILY_LIMIT)||200));
 const mac=value=>crypto.createHmac('sha256',secret).update(value).digest('hex');
 const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));
 const emailKey=email=>mac('email:'+email);
 function remove(id){const row=pending.get(id);if(row&&byEmail.get(row.key)===id)byEmail.delete(row.key);pending.delete(id)}
 function sweep(){const time=now();for(const [id,row]of pending)if(row.expires<=time&&!row.sending)remove(id);for(const [key,row]of rates)if(row.until<=time)rates.delete(key)}
 function consumeRate(key,limit,period){let row=rates.get(key);if(!row||row.until<=now()){if(rates.size>=3000)throw failure('AUTH_LIMIT',429);row={count:0,until:now()+period};rates.set(key,row)}if(++row.count>limit)throw failure('AUTH_LIMIT',429)}
 function cookie(name,value,seconds){return `${name}=${value}; Path=/api/auth; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure?'; Secure':''}`}
 function reply(res,status,data,cookies){if(res.destroyed||res.writableEnded)return;res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(cookies?{'Set-Cookie':cookies}:{})});res.end(JSON.stringify(data))}
 function session(req){
  const token=readCookie(req,SESSION_COOKIE);if(token.length>1500)return null;const [payload,signature,...rest]=token.split('.');
  if(rest.length||!payload||!signature||!equal(mac('session:'+payload),signature))return null;
  try{const data=JSON.parse(Buffer.from(payload,'base64url').toString());return data.v===1&&data.exp>now()&&data.exp<=now()+SESSION_MS&&normalizeEmail(data.email)===data.email?data:null}catch{return null}
 }
 function checkOrigin(req){
  const expected=origin?new URL(origin).origin:`http://${req.headers.host}`;
  if(req.headers.origin!==expected||req.headers['sec-fetch-site']==='cross-site')throw failure('ORIGIN_DENIED',403);
 }
 function checkClass(req){if(env.CLASS_CODE&&!equal(mac('class:'+String(req.headers['x-class-code']||'')),mac('class:'+env.CLASS_CODE)))throw failure('CLASS_LINK_REQUIRED',403)}
 async function handle(req,res,pathname){
  sweep();
  try{
   if(req.method==='GET'&&pathname==='/api/auth/session'){
    const user=session(req),row=pending.get(readCookie(req,PENDING_COOKIE));
    reply(res,200,{available:configured,authenticated:!!user,email:user?.email||null,pending:row&&!row.sending&&row.attempts<5?{email:row.email,expiresAt:row.expires,retryAt:row.retryAt}:null});return;
   }
   if(req.method!=='POST'||!['/api/auth/request','/api/auth/verify','/api/auth/logout'].includes(pathname)){reply(res,404,{error:'Not found'});return}
   checkOrigin(req);
   if(pathname==='/api/auth/logout'){reply(res,200,{ok:true},[cookie(SESSION_COOKIE,'',0)]);return}
   if(!configured)throw failure('EMAIL_NOT_CONFIGURED',503);
   const body=await readBody(req);
   // Render is a trusted proxy only when explicitly configured; otherwise limits are shared by socket IP.
   const ip=options.rateKey?options.rateKey(req):req.socket.remoteAddress||'unknown';
   consumeRate('requests:'+mac(ip),120,60000);
   if(pathname==='/api/auth/request'){
    checkClass(req);
    const email=normalizeEmail(body.email);if(!email)throw failure('INVALID_EMAIL');
    const key=emailKey(email),previous=pending.get(byEmail.get(key));
    if(previous&&(previous.sending||previous.retryAt>now()))throw failure('SEND_WAIT',429);
    const cooldown=rates.get('cooldown:'+key);if(cooldown&&cooldown.until>now())throw failure('SEND_WAIT',429);
    consumeRate('send:'+key,5,60*60*1000);consumeRate('send-ip:'+mac(ip),60,60*60*1000);consumeRate('cooldown:'+key,1,COOLDOWN_MS);
    if(now()-daily.start>=24*60*60*1000)daily={start:now(),count:0};
    if(daily.count>=dailyLimit)throw failure('MAIL_LIMIT',429);
    if(pending.size>=MAX_PENDING)throw failure('AUTH_LIMIT',429);
    const id=crypto.randomBytes(32).toString('base64url'),code=String(crypto.randomInt(0,1000000)).padStart(6,'0');
    const row={key,email,hash:mac('code:'+id+':'+code),expires:now()+CODE_MS,retryAt:now()+COOLDOWN_MS,attempts:0,sending:true};
    // Reserve before awaiting delivery. Concurrent clicks cannot send duplicate mail.
    if(previous)remove(byEmail.get(key));pending.set(id,row);byEmail.set(key,id);daily.count++;
    try{await deliver(email,code)}catch(error){remove(id);throw failure(error.code==='MAIL_LIMIT'?'MAIL_LIMIT':'MAIL_UNAVAILABLE',error.code==='MAIL_LIMIT'?429:503)}
    row.sending=false;
    reply(res,200,{ok:true,email,expiresAt:row.expires,retryAt:row.retryAt},[cookie(PENDING_COOKIE,id,CODE_MS/1000)]);return;
   }
   consumeRate('verify:'+mac(ip),120,60000);
   const id=readCookie(req,PENDING_COOKIE),row=pending.get(id);
   if(!row||row.sending||row.expires<=now())throw failure('CODE_EXPIRED');
   if(row.attempts>=5)throw failure('CODE_LOCKED',429);
   row.attempts++;
   if(typeof body.code!=='string'||!/^\d{6}$/.test(body.code)||!equal(row.hash,mac('code:'+id+':'+body.code))){throw failure(row.attempts>=5?'CODE_LOCKED':'CODE_INVALID',row.attempts>=5?429:400)}
   // Consume the challenge synchronously before creating the session (one-use code).
   remove(id);
   const payload=Buffer.from(JSON.stringify({v:1,email:row.email,exp:now()+SESSION_MS,nonce:crypto.randomBytes(12).toString('hex')})).toString('base64url');
   reply(res,200,{ok:true,email:row.email},[cookie(PENDING_COOKIE,'',0),cookie(SESSION_COOKIE,payload+'.'+mac('session:'+payload),SESSION_MS/1000)]);
  }catch(error){const code=MESSAGES[error.code]?error.code:'AUTH_UNAVAILABLE',[cn,en]=MESSAGES[code];reply(res,error.status||503,{code,error:cn,error_en:en,...(code==='SEND_WAIT'?{retryAfter:60}:{})})}
 }
 return {handle,configured};
}
module.exports={createEmailAuth,normalizeEmail};
