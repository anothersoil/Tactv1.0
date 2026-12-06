const assert=require('node:assert/strict'),http=require('node:http');
const {createEmailAuth,normalizeEmail}=require('../email-auth.cjs');
const {createMailSender}=require('../mail-provider.cjs');
const env={BREVO_API_KEY:'test-api-key-only',EMAIL_FROM:'teacher@example.test',AUTH_SESSION_SECRET:'test-only-session-secret-at-least-32-characters',CLASS_CODE:'test-class',PUBLIC_ORIGIN:'https://class.example',NODE_ENV:'production'};
let time=Date.now(),mail=[],rejectDelivery=false,hold=null;
const deliver=async(email,code)=>{mail.push({email,code});if(hold)await hold;if(rejectDelivery)throw Error('Provider internal details must never be returned')};
let auth=createEmailAuth({env,now:()=>time,deliver});
const server=http.createServer((req,res)=>auth.handle(req,res,new URL(req.url,'http://localhost').pathname));
let base;const jar=new Map();
function storeCookies(response,store){for(const line of response.headers.getSetCookie()){const [name,value]=line.split(';')[0].split('=');if(/Max-Age=0(?:;|$)/.test(line))store.delete(name);else store.set(name,value)}}
async function call(endpoint,body,options={}){
 const cookies=options.jar||jar,headers={Origin:env.PUBLIC_ORIGIN,'Content-Type':'application/json','X-Class-Code':'test-class',Cookie:[...cookies].map(([k,v])=>k+'='+v).join(';'),...options.headers};
 const response=await fetch(base+'/api/auth/'+endpoint,{method:body===undefined?'GET':'POST',headers,...(body===undefined?{}:{body:options.raw||JSON.stringify(body)})});
 const data=await response.json();storeCookies(response,cookies);return {status:response.status,data,headers:response.headers};
}
async function send(email){const result=await call('request',{email});assert.equal(result.status,200,JSON.stringify(result.data));return result}
async function run(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port;
 assert.equal(normalizeEmail(' Student+one@Example.Test '),'student+one@example.test');
 for(const bad of ['a\r\nb@example.test','a@example..com','.a@example.test','a@-host.test','a@@example.test','x'.repeat(65)+'@example.test'])assert.equal(normalizeEmail(bad),null);
 assert.equal((await call('session')).data.available,true);
 assert.equal((await call('request',{email:'student@example.test'},{headers:{Origin:'https://bad.example'}})).status,403);
 assert.equal((await call('request',{email:'student@example.test'},{headers:{'X-Class-Code':''}})).status,403);
 assert.equal((await call('request',{email:'not-email'})).status,400);
 assert.equal((await call('request',{email:'student@example.test'},{headers:{'Content-Type':'text/plain'}})).status,415);
 assert.equal((await call('request',{}, {raw:'{'})).status,400);
 assert.equal((await call('request',{email:'x'.repeat(2200)})).status,413);
 assert.equal(mail.length,0,'rejected requests never send email');
 const first=await send('student@example.test'),challenge=new Map(jar),code=mail.at(-1).code;
 assert.match(code,/^\d{6}$/);assert(!JSON.stringify(first.data).includes(code));assert(!JSON.stringify(first.data).includes('hash'));
 assert.match(first.headers.getSetCookie()[0],/HttpOnly; SameSite=Strict; Max-Age=600; Secure/);
 assert.equal((await call('request',{email:'student@example.test'})).data.code,'SEND_WAIT');assert.equal(mail.length,1);
 assert.equal((await call('session')).data.pending.email,'student@example.test');
 assert.equal((await call('verify',{code},{jar:new Map()})).data.code,'CODE_EXPIRED','email code cannot be used in another browser');
 assert.equal((await call('verify',{code:code==='000000'?'000001':'000000'})).data.code,'CODE_INVALID');
 const verified=await call('verify',{code});assert.equal(verified.status,200);assert.equal((await call('session')).data.email,'student@example.test');
 assert.match(verified.headers.getSetCookie().join(';'),/Max-Age=86400; Secure/);
 assert.equal((await call('verify',{code},{jar:challenge})).data.code,'CODE_EXPIRED','used challenge cannot be replayed');
 const goodSession=new Map(jar),tampered=new Map(jar);tampered.set('tact_email_session',tampered.get('tact_email_session')+'x');assert.equal((await call('session',undefined,{jar:tampered})).data.authenticated,false);
 await send('other@example.test');const otherChallenge=new Map(jar);
 auth=createEmailAuth({env,now:()=>time,deliver});assert.equal((await call('session',undefined,{jar:goodSession})).data.authenticated,true,'signed session survives server restart');
 assert.equal((await call('verify',{code:mail.at(-1).code},{jar:otherChallenge})).data.code,'CODE_EXPIRED','pending code fails safely after restart');
 const logout=await call('logout',{}, {jar:goodSession});assert.equal(logout.status,200);assert.equal((await call('session',undefined,{jar:goodSession})).data.authenticated,false);
 await send('resend@example.test');const oldChallenge=new Map(jar),oldCode=mail.at(-1).code;time+=61000;await send('resend@example.test');
 assert.equal((await call('verify',{code:oldCode},{jar:oldChallenge})).data.code,'CODE_EXPIRED');
 assert.equal((await call('verify',{code:mail.at(-1).code})).status,200);
 await send('locked@example.test');const lockedCode=mail.at(-1).code;
 for(let i=0;i<5;i++){const r=await call('verify',{code:lockedCode==='000000'?'000001':'000000'});assert.equal(r.data.code,i===4?'CODE_LOCKED':'CODE_INVALID')}
 assert.equal((await call('verify',{code:lockedCode})).data.code,'CODE_LOCKED');time+=61000;await send('locked@example.test');assert.equal((await call('verify',{code:mail.at(-1).code})).status,200);
 await send('expired@example.test');time+=600001;assert.equal((await call('verify',{code:mail.at(-1).code})).data.code,'CODE_EXPIRED');
 rejectDelivery=true;const failed=await call('request',{email:'fail@example.test'});assert.equal(failed.data.code,'MAIL_UNAVAILABLE');assert(!JSON.stringify(failed).includes('Provider internal'));assert.equal((await call('session')).data.pending,null);rejectDelivery=false;
 let unblock;hold=new Promise(resolve=>unblock=resolve);const count=mail.length,concurrent=call('request',{email:'concurrent@example.test'});
 while(mail.length===count)await new Promise(resolve=>setTimeout(resolve,5));
 assert.equal((await call('request',{email:'concurrent@example.test'},{jar:new Map()})).data.code,'SEND_WAIT');assert.equal(mail.length,count+1);unblock();hold=null;assert.equal((await concurrent).status,200);
 time+=24*60*60*1000+1;assert.equal((await call('session')).data.authenticated,false);
 auth=createEmailAuth({env:{...env,EMAIL_DAILY_LIMIT:'2'},now:()=>time,deliver});await send('limit1@example.test');await send('limit2@example.test');const beforeLimit=mail.length;assert.equal((await call('request',{email:'limit3@example.test'})).data.code,'MAIL_LIMIT');assert.equal(mail.length,beforeLimit);
 auth=createEmailAuth({env:{},deliver});assert.equal((await call('session')).data.available,false);assert.equal((await call('request',{email:'student@example.test'},{headers:{Origin:base}})).data.code,'EMAIL_NOT_CONFIGURED');
 let outbound;
 const sender=createMailSender(env,async(url,options)=>{outbound={url,options};return new Response(JSON.stringify({messageId:'test-message'}),{status:201,headers:{'Content-Type':'application/json'}})});
 await sender('student@example.test','654321');assert.equal(outbound.url,'https://api.brevo.com/v3/smtp/email');const payload=JSON.parse(outbound.options.body);assert.equal(payload.to[0].email,'student@example.test');assert.equal(payload.sender.email,env.EMAIL_FROM);assert(payload.textContent.includes('654321'));assert(!payload.textContent.includes(env.BREVO_API_KEY));assert.equal(outbound.options.headers['api-key'],env.BREVO_API_KEY);
 for(const status of [401,403,429,500])await assert.rejects(createMailSender(env,async()=>new Response('sensitive upstream error',{status}))('student@example.test','654321'),error=>error.code===(status===429?'MAIL_LIMIT':'MAIL_UNAVAILABLE')&&!error.message.includes('sensitive'));
 await assert.rejects(createMailSender(env,async()=>new Response('{}',{status:201}))('student@example.test','654321'),{code:'MAIL_UNAVAILABLE'});
 console.log('PASS: real server-generated OTP workflow with injected mail delivery; origin/class link checks, expiry, five-attempt lock, one-use codes, resend invalidation, cookies, tamper rejection, restart behavior, concurrency and quotas; HTTPS provider payload and failures. No real emails sent.');
}
run().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>server.close());
