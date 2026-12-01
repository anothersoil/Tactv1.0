const assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {createClassroomServer}=require('../server.cjs');
const wait=ms=>new Promise(r=>setTimeout(r,ms));let workers=[],stall=false,engineError=false;
class FakeWorker extends EventEmitter{constructor(){super();workers.push(this);setImmediate(()=>this.emit('message',{ready:true,rss:1000}))}postMessage(m){if(!stall)setTimeout(()=>this.emit('message',engineError?{id:m.id,error:true}:{id:m.id,text:'三点可以，在哪家咖啡店见？'}),20)}terminate(){this.emit('exit',1);return Promise.resolve()}}
const app=createClassroomServer({env:{PORT:'8772',HOST:'127.0.0.1',PUBLIC_ORIGIN:'https://class.example',CLASS_CODE:'test-class',REQUESTS_PER_IP_MINUTE:'1000'},workerFactory:()=>new FakeWorker(),jobTimeoutMs:1500}),base='http://127.0.0.1:8772';
const pcm=Buffer.alloc(16000);for(let i=0;i<pcm.length;i+=2)pcm.writeInt16LE(2000,i);
async function request(body=pcm,headers={},method='POST',url='/api/transcribe'){const r=await fetch(base+url,{method,headers:{'Content-Type':'application/octet-stream','X-Class-Code':'test-class',Origin:'https://class.example',...headers},...(method==='POST'?{body}:{})});return {status:r.status,headers:r.headers,body:r.status===204?'':await r.text()}}
(async()=>{app.start();await wait(50);
 assert.equal((await request(undefined,{},'GET','/api/health')).status,200);
 assert.equal((await request(pcm,{'X-Class-Code':'wrong'})).status,401);
 assert.equal((await request(pcm,{Origin:'https://other.example'})).status,403);
 const preflight=await request(undefined,{},'OPTIONS');assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),'https://class.example');
 assert.equal((await request(pcm,{'Content-Type':'audio/wav'})).status,415);
 assert.equal((await request(Buffer.alloc(960002))).status,413);
 assert.equal((await request(Buffer.alloc(100))).status,400);
 assert.equal((await request(Buffer.alloc(8001))).status,400);
 assert.equal((await request(Buffer.alloc(16000))).status,422);
 assert.equal((await request()).status,200);
 engineError=true;assert.equal((await request()).status,422);engineError=false;assert.equal((await request()).status,200);
 const forbidden=await request(undefined,{},'GET','/speech-worker.cjs');assert.equal(forbidden.status,404);
 assert.equal((await request(undefined,{},'GET','/recorder-worklet.js')).status,200);
 stall=true;const requests=[request()];await wait(50);for(let i=0;i<20;i++){requests.push(request());await wait(5)}await wait(100);const busy=await request();assert.equal(busy.status,429);
 assert.equal(JSON.parse((await request(undefined,{},'GET','/api/health')).body).queued,20);
 workers[0].terminate();assert((await Promise.all(requests)).every(r=>r.status===503));stall=false;
 await wait(2200);assert.equal((await request()).status,200);
 assert.equal(JSON.parse((await request(undefined,{},'GET','/api/health')).body).storesAudio,false);
 stall=true;assert.equal((await request()).status,504);stall=false;await wait(2200);assert.equal((await request()).status,200);
 console.log('PASS: classroom code, CORS, preflight, payload limits, silence, failure recovery, queue capacity, worker restart and hung-job recovery, private source denied, worklet served.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>app.close());
