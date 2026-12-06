const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createClassroomServer}=require('../server.cjs');
const app=createClassroomServer({env:{...process.env,HOST:'127.0.0.1',PORT:'8771',ASR_THREADS:'1',CLASS_CODE:''}}),base='http://127.0.0.1:8771';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function post(pcm){const start=performance.now(),res=await fetch(base+'/api/transcribe',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:pcm}),data=await res.json();assert.equal(res.status,200,JSON.stringify(data));assert(data.text);return {ms:Math.round(performance.now()-start),text:data.text}}
(async()=>{app.start();for(let i=0;i<120;i++){await sleep(250);if((await fetch(base+'/api/health')).ok)break}assert((await fetch(base+'/api/health')).ok,'engine ready');
 const readyMiB=Math.round(app.metrics.peakRss/1048576),wav=fs.readFileSync(path.join(__dirname,'audio/1.wav')),offset=wav.indexOf('data',32),clip=wav.subarray(offset+8,offset+8+wav.readUInt32LE(offset+4));assert.equal(wav.readUInt32LE(24),16000);
 const sample=await post(clip),tenSeconds=Buffer.alloc(320000);for(let i=0;i<tenSeconds.length;i++)tenSeconds[i]=clip[i%clip.length];
 const started=performance.now(),batch=await Promise.all(Array.from({length:12},()=>post(tenSeconds))),batchMs=Math.round(performance.now()-started);
 const longest=await post(Buffer.concat([tenSeconds,tenSeconds,tenSeconds]));
 const result={platform:process.platform,node:process.version,asrThreads:1,readyMiB,peakMiB:Math.round(app.metrics.peakRss/1048576),singleClip:sample,concurrentRequests:12,secondsPerRequest:10,batchMs,maxLatencyMs:Math.max(...batch.map(r=>r.ms)),thirtySecondRecordingMs:longest.ms,completed:app.metrics.completed};
 fs.mkdirSync(path.join(__dirname,'../checks'),{recursive:true});fs.writeFileSync(path.join(__dirname,'../checks/load-results.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>app.close());
