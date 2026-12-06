const assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {createClassroomServer}=require('../server.cjs');
class Worker extends EventEmitter{constructor(){super();setImmediate(()=>this.emit('message',{ready:true}))}terminate(){return Promise.resolve()}}
const base='http://127.0.0.1:8774',env={PORT:'8774',HOST:'127.0.0.1',PUBLIC_ORIGIN:base,CLASS_CODE:'install-test-only'};
let app;
async function start(){app=createClassroomServer({env,workerFactory:()=>new Worker()});await new Promise(r=>app.start().once('listening',r))}
async function stop(){await new Promise(r=>{app.server.once('close',r);app.close()})}
async function req(url,headers={},method='GET'){return fetch(base+url,{method,headers:{Connection:'close',...headers}})}
(async()=>{await start();
 const publicManifest=await req('/manifest.webmanifest');assert.equal((await publicManifest.json()).start_url,'/');
 assert.equal((await req('/manifest.webmanifest?prepared=1')).status,403);
 for(const headers of [{},{Origin:base,'X-Class-Code':'wrong'},{Origin:'https://evil.example','X-Class-Code':env.CLASS_CODE}])assert.equal((await req('/api/install/prepare',headers,'POST')).status,403);
 const auth=await req('/api/install/prepare',{Origin:base,'X-Class-Code':env.CLASS_CODE},'POST');assert.equal(auth.status,200);assert.deepEqual(await auth.json(),{ready:true});
 const rawCookie=auth.headers.get('set-cookie');assert(rawCookie.includes('HttpOnly'));assert(rawCookie.includes('SameSite=Strict'));assert(!rawCookie.includes(env.CLASS_CODE));
 const cookie=rawCookie.split(';')[0],manifestResponse=await req('/manifest.webmanifest?prepared=1',{Cookie:cookie});
 assert.equal(manifestResponse.headers.get('cache-control'),'private, no-store');assert.equal(manifestResponse.headers.get('vary'),'Cookie');
 const manifest=await manifestResponse.json();assert.equal(manifest.start_url,'/#join=install-test-only');assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'/');
 assert.equal((await req('/manifest.webmanifest?prepared=1',{Cookie:cookie+'tampered'})).status,403);
 for(const [url,mime] of [['/install.html','text/html'],['/service-worker.js','text/javascript'],['/offline.html','text/html'],['/assets/app/icon-192.png','image/png']]){const r=await req(url);assert.equal(r.status,200,url);assert(r.headers.get('content-type').startsWith(mime));assert(!(await r.text()).includes(env.CLASS_CODE));}
 assert.equal((await req('/assets/app/../../server.cjs')).status,404);assert.equal((await req('/install-support.cjs')).status,404);
 await stop();env.CLASS_CODE='rotated-class';await start();assert.equal((await req('/manifest.webmanifest?prepared=1',{Cookie:cookie})).status,403);
 console.log('PASS: install origin/access checks, cookie scope, private manifest, tampering, class rotation, public assets, and source isolation. No real speech or email calls.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>app.close());
