const testStorage=require('./test-storage.cjs');
const testProfile=testStorage.makeProfile('tact-install-test-');
const cp=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {createClassroomServer}=require('../server.cjs');
const base='http://127.0.0.1:8775',access='mobile-browser-only';
class Worker extends EventEmitter{constructor(){super();setImmediate(()=>this.emit('message',{ready:true}))}postMessage(m){setImmediate(()=>this.emit('message',{id:m.id,text:'三点可以，在哪家咖啡店见？'}))}terminate(){return Promise.resolve()}}
function createApp(){return createClassroomServer({env:{PORT:'8775',HOST:'127.0.0.1',PUBLIC_ORIGIN:base,CLASS_CODE:access},workerFactory:()=>new Worker()})}let app=createApp();
const browser=cp.spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+testProfile],{windowsHide:true,stdio:['ignore','ignore','pipe','pipe','pipe']});
browser.once('exit',()=>testStorage.removeProfile(testProfile));
let seq=0,buf='',sid;const pending=new Map(),errors=[];
browser.stdio[4].on('data',d=>{buf+=d.toString();let i;while((i=buf.indexOf('\0'))>=0){const m=JSON.parse(buf.slice(0,i));buf=buf.slice(i+1);if(pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(p.method+': '+m.error.message)):p.resolve(m.result)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)}});
function cmd(method,params={},sessionId=sid){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject,method});browser.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0')})}
async function run(expression){const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(expr){const end=Date.now()+15000;while(Date.now()<end){if(await run(expr))return;await delay(80)}throw Error('Timed out: '+expr+'\n'+await run('document.body.innerText.slice(-800)'))}
const deadline=setTimeout(()=>{browser.kill();app.close();process.exit(2)},90000);
(async()=>{await new Promise(r=>app.start().once('listening',r));
 const target=await cmd('Target.createTarget',{url:'about:blank'},false);sid=(await cmd('Target.attachToTarget',{targetId:target.targetId,flatten:true},false)).sessionId;
 await cmd('Runtime.enable');await cmd('Page.enable');await cmd('Network.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await cmd('Page.navigate',{url:base+'/#join='+access});await until('!!document.querySelector(".install-link")');
 assert.equal(await run('document.querySelector(".install-link").getAttribute("href")'),'/install.html#join='+access);
 await run('document.querySelector(".install-link").click()');await until('document.getElementById("instructions")&&!document.getElementById("instructions").hidden');
 assert(!await run('document.cookie.includes("tact_install")'));
 assert(!await run('document.body.innerText.includes('+JSON.stringify(access)+')'));
 assert(await run('document.documentElement.scrollWidth<=innerWidth'));
 const {data}=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.mkdirSync(path.resolve(__dirname,'../checks'),{recursive:true});fs.writeFileSync(path.resolve(__dirname,'../checks/mobile-install.png'),Buffer.from(data,'base64'));
 const manifest=await run('fetch(document.getElementById("manifest").href).then(r=>r.json())');assert.equal(manifest.start_url,'/#join='+access);
 // New browser context has no Safari/browser cookies or storage. The manifest
 // launch URL must independently restore classroom access in the installed app.
 const ctx=await cmd('Target.createBrowserContext',{},false);const fresh=await cmd('Target.createTarget',{url:'about:blank',browserContextId:ctx.browserContextId},false);
 sid=(await cmd('Target.attachToTarget',{targetId:fresh.targetId,flatten:true},false)).sessionId;await cmd('Runtime.enable');await cmd('Page.enable');await cmd('Network.enable');
 await cmd('Page.navigate',{url:base+manifest.start_url});await until('typeof classCode!=="undefined"&&classCode==='+JSON.stringify(access));
 const transcribed=await run('(async()=>{const pcm=new Int16Array(8000).fill(2000);const r=await fetch("/api/transcribe",{method:"POST",headers:{"Content-Type":"application/octet-stream","X-Class-Code":classCode},body:pcm});return {status:r.status,data:await r.json()}})()');assert.equal(transcribed.status,200);assert(transcribed.data.text.includes('咖啡'));
 await cmd('Page.navigate',{url:base+'/install.html'});await until('document.getElementById("status")&&document.getElementById("status").textContent.includes("老师")');assert(await run('document.getElementById("instructions").hidden'));
 await cmd('Page.navigate',{url:base+'/install.html#join=wrong'});await until('document.getElementById("status")&&document.getElementById("status").textContent.includes("失效")');
 await cmd('Page.navigate',{url:base+manifest.start_url});await until('typeof classCode!=="undefined"');await run('navigator.serviceWorker.ready');await cmd('Page.reload');await until('!!navigator.serviceWorker.controller');
 await new Promise(resolve=>{app.server.once('close',resolve);app.close();app.server.closeAllConnections()});await cmd('Page.reload');await until('document.body.innerText.includes("请连接网络")');
 app=createApp();await new Promise(r=>app.start().once('listening',r));await run('document.querySelector("button").click()');await until('typeof classCode!=="undefined"');
 const cachesList=await run('(async()=>{const keys=await caches.keys();return (await Promise.all(keys.map(async k=>(await (await caches.open(k)).keys()).map(r=>new URL(r.url).pathname)))).flat()})()');assert(cachesList.every(p=>p==='/offline.html'||p.startsWith('/assets/app/icon-')));
 await cmd('Network.setUserAgentOverride',{userAgent:'Mozilla/5.0 Android TactAndroid/0.7.1'});await cmd('Page.reload');await until('typeof classCode!=="undefined"');assert(!await run('document.querySelector(".install-link")!==null'));
 assert.deepEqual(errors,[]);console.log('PASS: install guidance, isolated installed-app launch, authorized transcript request, invalid links, offline/reconnect, public-only cache, Android wrapper UI. Browser is Chrome emulation, not an actual iPhone/Android device.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{clearTimeout(deadline);browser.kill();app.close()});
