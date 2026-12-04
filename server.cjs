const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {Worker}=require('node:worker_threads');
const {createEmailAuth}=require('./email-auth.cjs');
const {createInstallSupport}=require('./install-support.cjs');
const ROOT=__dirname,MAX_BYTES=16000*2*30,MAX_QUEUE=20;
function createClassroomServer(options={}){
 const env=options.env||process.env,port=Number(env.PORT||env.TACT_PORT||8766),host=env.HOST||(env.PORT?'0.0.0.0':'127.0.0.1');
 const provider=env.ASR_PROVIDER||'local';if(!['local','tencent'].includes(provider))throw Error('Unknown speech provider');
 const publicOrigin=env.PUBLIC_ORIGIN||env.RENDER_EXTERNAL_URL||'';
 const origins=new Set((env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean));if(publicOrigin)origins.add(new URL(publicOrigin).origin);
 let ready=false,worker=null,active=null,sequence=0,restarts=0,uploads=0,quotaUntil=0,closing=false,restartTimer;const queue=[],rates=new Map();
 const classHash=env.CLASS_CODE?crypto.createHash('sha256').update(env.CLASS_CODE).digest():null;
 const metrics={requests:0,completed:0,failed:0,peakRss:0};
 function json(res,status,body,headers={}){if(!res.destroyed&&!res.writableEnded){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(body))}}
 function failure(res,status,code,message,en,headers={}){json(res,status,{error:message,error_en:en,code},headers)}
 function finish(job,status,body){clearTimeout(job.timer);json(job.res,status,body)}
 function pump(){
  if(!ready||active)return;
  while(queue.length){const job=queue.shift();if(job.res.destroyed||job.cancelled){clearTimeout(job.timer);continue}active=job;job.started=Date.now();worker.postMessage({id:job.id,pcm:job.pcm});return}
 }
 function boot(){
  if(closing)return;ready=false;if(provider==='tencent'&&!env.CLASS_CODE){console.error('Set CLASS_CODE before enabling cloud recognition.');return}
  worker=options.workerFactory?options.workerFactory():new Worker(path.join(ROOT,provider==='tencent'?'cloud-speech-worker.cjs':'speech-worker.cjs'),{env:{...process.env,...env}});
  let handled=false;
  const fail=()=>{if(handled||closing)return;handled=true;ready=false;
   if(active){finish(active,503,{code:'ENGINE_RESTARTING',error:'语音服务正在恢复，请稍后重试。',error_en:'The speech service is restarting. Please retry shortly.'});active=null}
   for(const job of queue.splice(0))finish(job,503,{code:'ENGINE_RESTARTING',error:'语音服务正在恢复，请稍后重试。',error_en:'The speech service is restarting. Please retry shortly.'});
   if(restarts++<3)restartTimer=setTimeout(boot,2000);
  };
  worker.on('message',m=>{
   if(handled||closing)return;
   if(m.ready){ready=true;metrics.peakRss=Math.max(metrics.peakRss,m.rss||0);console.log('Chinese speech recognition ready');pump();return}
   if(!active||m.id!==active.id)return;const job=active;active=null;metrics.peakRss=Math.max(metrics.peakRss,m.rss||0);
   if(m.cloudError){metrics.failed++;if(m.cloudError.kind==='quota')quotaUntil=Date.now()+(options.quotaCooldownMs||60000);const {status,code,error,error_en}=m.cloudError;finish(job,status,{code,error,error_en})}
   else if(m.error){metrics.failed++;finish(job,422,{code:'RECOGNITION_FAILED',error:'没有识别出清楚的中文，请重录一句。',error_en:'No clear Mandarin was recognised. Please record another reply.'})}
   else{const text=String(m.text||'').replace(/<\|[^|]*\|>/g,'').trim();if(text){metrics.completed++;finish(job,200,{text})}else{metrics.failed++;finish(job,422,{code:'NO_SPEECH',error:'没有识别到语音，请靠近麦克风重试。',error_en:'No speech recognised. Move closer to your microphone and retry.'})}}
   pump();
  });
  worker.on('error',e=>{console.error('Speech engine unavailable:',e.code||e.name);fail()});worker.on('exit',fail);
 }
 function allowed(req,res){
  const origin=req.headers.origin;
  if(!origin)return true;
  const localHost=String(req.headers.host||'');
  const same=publicOrigin?origin===new URL(publicOrigin).origin:(localHost==='127.0.0.1:'+port||localHost==='localhost:'+port)&&origin==='http://'+localHost;
  if(!same&&!origins.has(origin)){failure(res,403,'ORIGIN_DENIED','请从老师提供的课堂链接使用语音。','Please use the classroom link supplied by your teacher.');return false}
  res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');return true;
 }
 function rateKey(req){if(env.TRUST_PROXY==='1'){const forwarded=String(req.headers['x-forwarded-for']||'').split(',').map(s=>s.trim()).filter(Boolean);if(forwarded.length)return forwarded.at(-1)}return req.socket.remoteAddress||'unknown'}
 function rateOK(req){const key=rateKey(req),now=Date.now();let row=rates.get(key);if(!row||now-row.start>60000){row={start:now,count:0};rates.set(key,row)}if(rates.size>5000){for(const [k,r]of rates)if(now-r.start>60000)rates.delete(k);if(rates.size>5000)return false}return ++row.count<=Number(env.REQUESTS_PER_IP_MINUTE||240)}
 const emailAuth=createEmailAuth({env,rateKey,...options.emailAuth});
 const installSupport=createInstallSupport(env);
 const server=http.createServer((req,res)=>{
  let url;try{url=new URL(req.url,'http://localhost')}catch{res.writeHead(400);res.end();return}
  if(url.pathname.startsWith('/api/')){
   if(!allowed(req,res))return;
   if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, X-Class-Code','Access-Control-Max-Age':'600'});res.end();return}
  }
  if(installSupport(req,res,url))return;
  if(url.pathname.startsWith('/api/auth/')){void emailAuth.handle(req,res,url.pathname);return}
  if(req.method==='GET'&&url.pathname==='/api/health'){
   json(res,ready?200:503,{app:'tact-v07',ready,requiresClassCode:!!classHash,maxSeconds:30,queued:queue.length,capacity:MAX_QUEUE,recognition:'classroom-server',provider,storesAudio:false});return;
  }
  if(req.method==='POST'&&url.pathname==='/api/transcribe'){
   if(!ready){failure(res,503,'WARMING_UP','语音服务正在启动，请稍后重试。','The speech service is starting. Please retry shortly.',{'Retry-After':'5'});return}
   if(classHash){const candidate=crypto.createHash('sha256').update(String(req.headers['x-class-code']||'')).digest();if(!crypto.timingSafeEqual(candidate,classHash)){failure(res,401,'CLASS_CODE_REQUIRED','请重新打开老师发来的完整课堂链接。','Please reopen the full classroom link supplied by your teacher.');return}}
   if(quotaUntil>Date.now()){failure(res,429,'QUOTA_EXHAUSTED','语音额度暂不可用，请改用文字回答并告知老师。','Voice allowance unavailable. Please type your reply and tell your teacher.');return}
   if(!rateOK(req)){failure(res,429,'RATE_LIMIT','请求比较频繁，请稍等一分钟再试。','Too many requests. Please wait a minute.',{'Retry-After':'60'});return}
   if(queue.length+uploads>=MAX_QUEUE){failure(res,429,'BUSY','同学们正在集中作答，请稍等几秒后重试。','Many students are answering. Please retry in a few seconds.',{'Retry-After':'5'});return}
   if(req.headers['content-type']!=='application/octet-stream'){failure(res,415,'AUDIO_FORMAT','录音格式不支持，请用网页录音按钮重新录制。','Record again using the microphone button.');return}
   if(Number(req.headers['content-length']||0)>MAX_BYTES){failure(res,413,'TOO_LONG','每次最多录制30秒。','Record up to 30 seconds per reply.');req.resume();return}
   uploads++;let counted=true;const releaseUpload=()=>{if(counted){counted=false;uploads--}};res.once('close',releaseUpload);const chunks=[];let size=0,done=false;const timer=setTimeout(()=>{if(!done){done=true;failure(res,408,'UPLOAD_TIMEOUT','录音上传超时，请重试。','Audio upload timed out. Please retry.');req.resume()}},20000);
   req.on('aborted',()=>{done=true;clearTimeout(timer)});req.on('error',()=>{done=true;clearTimeout(timer)});
   req.on('data',chunk=>{if(done)return;size+=chunk.length;if(size>MAX_BYTES){done=true;clearTimeout(timer);chunks.length=0;failure(res,413,'TOO_LONG','每次最多录制30秒。','Record up to 30 seconds per reply.');return}chunks.push(chunk)});
   req.on('end',()=>{
    releaseUpload();clearTimeout(timer);if(done)return;done=true;
    if(!ready){failure(res,503,'ENGINE_RESTARTING','语音服务正在恢复，请稍后重试。','The speech service is restarting. Please retry shortly.');return}
    if(size<8000||size%2){failure(res,400,'TOO_SHORT','请说完一句后再结束录音。','Please finish a short sentence before stopping.');return}
    if(queue.length>=MAX_QUEUE){failure(res,429,'BUSY','当前作答较多，请稍后重试。','The classroom is busy. Please retry shortly.');return}
    const pcm=Buffer.concat(chunks);let energy=0;for(let i=0;i<size;i+=2)energy+=(pcm.readInt16LE(i)/32768)**2;
    if(Math.sqrt(energy/(size/2))<0.0015){failure(res,422,'NO_SPEECH','声音太小或没有声音，请靠近麦克风重试。','No clear audio. Move closer to the microphone and retry.');return}
    const job={id:++sequence,res,pcm,cancelled:false};metrics.requests++;
    job.timer=setTimeout(()=>{job.cancelled=true;failure(res,504,'RECOGNITION_TIMEOUT','识别用时较长，请稍后重试。','Recognition timed out. Please retry.');const i=queue.indexOf(job);if(i>=0)queue.splice(i,1);if(active===job){ready=false;worker.terminate()}},options.jobTimeoutMs||75000);
    res.on('close',()=>{job.cancelled=true;const i=queue.indexOf(job);if(i>=0){queue.splice(i,1);clearTimeout(job.timer)}});
    queue.push(job);pump();
   });return;
  }
  if(req.method==='GET'||req.method==='HEAD'){
   const asset=/^\/assets\/audio\/[a-f0-9]{16}\.wav$/.test(url.pathname),isIndex=url.pathname==='/'||url.pathname==='/index.html';
   const publicFiles={'/install.html':'text/html; charset=utf-8','/offline.html':'text/html; charset=utf-8','/service-worker.js':'text/javascript; charset=utf-8','/assets/app/icon-180.png':'image/png','/assets/app/icon-192.png':'image/png','/assets/app/icon-512.png':'image/png'};
   const publicType=Object.hasOwn(publicFiles,url.pathname)?publicFiles[url.pathname]:null;
   const worklet=url.pathname==='/recorder-worklet.js';if(asset||isIndex||worklet||publicType){const file=path.join(ROOT,isIndex?'index.html':url.pathname.slice(1));fs.stat(file,(err,stat)=>{if(err||!stat.isFile()){res.writeHead(404);res.end();return}const mime=publicType||(asset?'audio/wav':worklet?'text/javascript; charset=utf-8':'text/html; charset=utf-8');res.writeHead(200,{'Content-Type':mime,'Content-Length':stat.size,'Cache-Control':asset?'public, max-age=31536000, immutable':'no-cache','X-Content-Type-Options':'nosniff','Permissions-Policy':'microphone=(self)'});if(req.method==='HEAD')res.end();else fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res)});return}
  }
  json(res,404,{error:'Not found'});
 });
 server.requestTimeout=90000;server.headersTimeout=15000;server.maxRequestsPerSocket=100;
 function close(){closing=true;ready=false;clearTimeout(restartTimer);for(const j of queue.splice(0))finish(j,503,{error:'Server stopping'});if(active){finish(active,503,{error:'Server stopping'});active=null}server.close();return worker?.terminate()}
 return {server,metrics,start(){boot();server.listen(port,host,()=>console.log('Tact V0.7 classroom server on '+host+':'+port));return server},close};
}
module.exports={createClassroomServer};
if(require.main===module){const app=createClassroomServer();app.start();for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{app.close();setTimeout(()=>process.exit(0),1000).unref()});}
