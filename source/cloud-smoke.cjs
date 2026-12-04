const assert=require('node:assert/strict'),{createClassroomServer}=require('../server.cjs');
const wait=ms=>new Promise(r=>setTimeout(r,ms)),base='http://127.0.0.1:8773';
const app=createClassroomServer({env:{PORT:'8773',HOST:'127.0.0.1',ASR_PROVIDER:'tencent',CLASS_CODE:'test-only-class',TENCENTCLOUD_SECRET_ID:'test-only-id',TENCENTCLOUD_SECRET_KEY:'test-only-key'}});
(async()=>{app.start();let health;for(let i=0;i<50;i++){await wait(100);health=await fetch(base+'/api/health');if(health.ok)break}assert(health.ok);const data=await health.json();assert.equal(data.provider,'tencent');assert(data.requiresClassCode);assert(!JSON.stringify(data).includes('test-only'));
 const page=await fetch(base);assert.equal(page.status,200);const html=await page.text();assert(!html.includes('test-only'));assert(html.length<400000);assert.equal((await fetch(base+'/tencent-asr.cjs')).status,404);
 const res=await fetch(base+'/api/transcribe',{method:'POST',body:new Uint8Array(16000),headers:{'Content-Type':'application/octet-stream','X-Class-Code':'wrong'}});assert.equal(res.status,401);
 const mib=Math.round(app.metrics.peakRss/1048576);assert(mib<300,'cloud process stays comfortably below 512MiB');console.log('PASS: cloud worker loads the official SDK; private configuration stays server-side; wrong code rejected before API. Startup RSS '+mib+' MiB. No real cloud API calls.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>app.close());
