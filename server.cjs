// Local-only speech service. Audio is held in memory and is never saved or uploaded.
const http=require('http'),fs=require('fs'),path=require('path');
const {Worker,isMainThread,parentPort}=require('worker_threads');
const modelDir=path.join(__dirname,'models','sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17');
if(!isMainThread){
 const sherpa=require('sherpa-onnx-node');
 const recognizer=new sherpa.OfflineRecognizer({featConfig:{sampleRate:16000,featureDim:80},modelConfig:{senseVoice:{model:path.join(modelDir,'model.int8.onnx'),language:'zh',useInverseTextNormalization:1},tokens:path.join(modelDir,'tokens.txt'),numThreads:2,provider:'cpu',debug:0}});
 parentPort.postMessage({ready:true});
 parentPort.on('message',({id,pcm})=>{try{const bytes=Buffer.from(pcm),samples=new Float32Array(bytes.length/2);for(let i=0;i<samples.length;i++)samples[i]=bytes.readInt16LE(i*2)/32768;const stream=recognizer.createStream();stream.acceptWaveform({sampleRate:16000,samples});recognizer.decode(stream);const result=recognizer.getResult(stream);parentPort.postMessage({id,text:result.text||''})}catch{parentPort.postMessage({id,error:'语音识别失败，请换一段录音重试。'})}});
}else{
 const port=Number(process.env.TACT_PORT||8766),host='127.0.0.1',origin='http://'+host+':'+port;
 let ready=false,workerError='',busy=false,seq=0;const pending=new Map(),worker=new Worker(__filename);
 worker.on('message',m=>{if(m.ready){ready=true;console.log('Chinese speech recognition ready: '+origin);return}const res=pending.get(m.id);if(!res)return;pending.delete(m.id);busy=false;json(res,m.error?422:200,m.error?{error:m.error}:{text:m.text})});
 worker.on('error',e=>{ready=false;busy=false;workerError=e.message;console.error('Speech engine:',workerError);for(const res of pending.values())json(res,503,{error:'本地语音服务停止，请重新启动言宜。'});pending.clear()});
 function json(res,status,obj){if(!res.destroyed){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}}
 const server=http.createServer((req,res)=>{
  if(req.headers.host!==host+':'+port&&req.headers.host!=='localhost:'+port){json(res,403,{error:'Invalid host'});return}
  if(req.headers.origin&&![origin,'http://localhost:'+port].includes(req.headers.origin)){json(res,403,{error:'Invalid origin'});return}
  const url=new URL(req.url,origin);
  if(req.method==='POST'&&url.pathname==='/api/stop'&&req.headers['content-type']==='application/json'){json(res,200,{stopped:true});server.close();worker.terminate().then(()=>process.exit(0));return}
  if(req.method==='GET'&&url.pathname==='/api/health'){json(res,200,{ready,app:'tact-v06',speech:workerError?'unavailable':'local'});return}
  if(req.method==='POST'&&url.pathname==='/api/transcribe'){
   if(!ready||busy){json(res,503,{error:busy?'正在处理上一段录音，请稍后重试。':'本地识别正在准备，请稍后重试。'});return}
   if(req.headers['content-type']!=='application/octet-stream'){json(res,415,{error:'Expected PCM audio'});return}
   const chunks=[];let size=0,ended=false;req.on('data',chunk=>{size+=chunk.length;if(size>16000*2*31){if(!ended){ended=true;json(res,413,{error:'录音超过30秒。'})}return}chunks.push(chunk)});
   req.on('end',()=>{if(ended)return;if(size<8000||size%2){json(res,400,{error:'录音太短或格式不正确。'});return}if(busy){json(res,503,{error:'正在识别，请稍后重试。'});return}const pcm=Buffer.concat(chunks);let energy=0;for(let i=0;i<size;i+=2)energy+=(pcm.readInt16LE(i)/32768)**2;if(Math.sqrt(energy/(size/2))<0.0015){json(res,422,{error:'没有听到清楚的声音，请靠近麦克风重试。'});return}busy=true;const id=++seq;pending.set(id,res);worker.postMessage({id,pcm});});return;
  }
  if(req.method==='GET'&&(url.pathname==='/'||url.pathname==='/index.html')){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});fs.createReadStream(path.join(__dirname,'index.html')).pipe(res);return}
  res.writeHead(404);res.end('Not found');
 });
 server.requestTimeout=120000;server.listen(port,host,()=>console.log('Tact V0.6: '+origin));
 server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port '+port+' is already in use.':e.message);worker.terminate();process.exitCode=1});
 process.on('SIGINT',()=>{server.close();worker.terminate();process.exit(0)});
}
