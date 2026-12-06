const testStorage=require('./test-storage.cjs');
const testProfile=testStorage.makeProfile('tact-conversation-test-');
const cp=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {createClassroomServer}=require('../server.cjs');
const port=8773,root=path.resolve(__dirname,'..');let deliveries=[],time=Date.now();
class Worker extends EventEmitter{constructor(){super();setImmediate(()=>this.emit('message',{ready:true}))}terminate(){return Promise.resolve()}}
const app=createClassroomServer({env:{PORT:String(port),HOST:'127.0.0.1',NODE_ENV:'development',PUBLIC_ORIGIN:'http://127.0.0.1:'+port,CLASS_CODE:'browser-test-code',BREVO_API_KEY:'test-mail-api-only',EMAIL_FROM:'teacher@example.test',AUTH_SESSION_SECRET:'browser-test-session-secret-at-least-32-characters'},workerFactory:()=>new Worker(),emailAuth:{now:()=>time,deliver:async(email,code)=>{deliveries.push({email,code})}}});
const browser=cp.spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+testProfile],{windowsHide:true,stdio:['ignore','ignore','pipe','pipe','pipe']});
browser.once('exit',()=>testStorage.removeProfile(testProfile));
let seq=0,buf='',sid;const pending=new Map(),errors=[];
browser.stdio[4].on('data',d=>{buf+=d.toString();let i;while((i=buf.indexOf('\0'))>=0){const m=JSON.parse(buf.slice(0,i));buf=buf.slice(i+1);if(pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)}});
function cmd(method,params={},sessionId=sid){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});browser.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')})}
async function run(expression){const result=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(expression){const end=Date.now()+10000;while(Date.now()<end){if(await run(expression))return;await delay(80)}throw Error('Timed out: '+expression+'\n'+await run('document.body.innerText.slice(-1000)'))}
async function route(value){await run('location.hash='+JSON.stringify(value));await delay(80)}
async function input(id,value){await run('document.getElementById('+JSON.stringify(id)+').value='+JSON.stringify(value)+';document.getElementById('+JSON.stringify(id)+').dispatchEvent(new Event("input",{bubbles:true}))')}
async function submitCode(code){await input('code',code);await run('document.querySelector("#verify-email-form").requestSubmit()');await until('!emailBusy')}
const deadline=setTimeout(()=>{browser.kill();app.close();process.exit(2)},90000);
async function send(text){await run('document.querySelector("#unit-input").value='+JSON.stringify(text)+';document.querySelector("#unit-reply").requestSubmit()')}
async function screenshot(name){await delay(300);const {data}=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(root,'checks',name+'.png'),Buffer.from(data,'base64'))}
(async()=>{
 await new Promise(resolve=>app.start().once('listening',resolve));
 const {targetId}=await cmd('Target.createTarget',{url:'about:blank'},undefined);sid=(await cmd('Target.attachToTarget',{targetId,flatten:true},undefined)).sessionId;
 await cmd('Runtime.enable');await cmd('Page.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 await cmd('Page.navigate',{url:'http://127.0.0.1:'+port+'/#join=browser-test-code'});await until('!!document.querySelector(".entry-greeting")');
 await route('u/I01/reply');
 assert(await run('getComputedStyle(document.querySelector(".partner")).animationName==="chat-in"'));
 assert(await run('!document.querySelector(".dialogue-guide")&&!document.querySelector(".starter")&&!document.querySelector(".pragmatic-feedback")'));
 await run('py=false;syncDisplay()');
 await send('三点可以，我们在哪碰面？');
 assert(await run('document.querySelector(".reply-result").hidden&&document.querySelector(".mine").classList.contains("chat-arrive")'),'reply is shown before feedback');
 await delay(100);assert(await run('document.querySelector(".reply-result").hidden'),'feedback does not appear before the reply animation');
 await until('!document.querySelector(".reply-result").hidden');
 assert(await run('document.querySelector(".pragmatic-feedback").dataset.status==="fit"&&!document.querySelector(".reply-improvement")'));
 await screenshot('07-correct-compact-reply');
 await run('render()');assert(await run('!document.querySelector(".reply-result").hidden&&!document.querySelector(".chat-arrive")'),'status re-render does not replay animation');
 await route('u/I01/follow');
 assert(await run('!!document.querySelector(".conversation-history")&&!document.querySelector(".conversation-history").open'));
 assert.equal(await run('document.querySelectorAll(".dialogue-current .bubble").length'),1);
 await send('好，到时见');await until('!document.querySelector(".reply-result").hidden');
 await run('document.querySelector("[data-practice=next]").click()');await send('我到了给你发消息');await until('!document.querySelector(".reply-result").hidden');
 const height=await run('document.querySelector("#app").getBoundingClientRect().height');assert(height<900,'last turn is compact with English on: '+height);
 assert.equal(await run('document.querySelectorAll(".pragmatic-feedback").length'),1);
 assert.equal(await run('document.querySelectorAll(".history-messages .mine").length'),2);
 await run('window.scrollTo(0,0)');await screenshot('08-compact-final-conversation');
 await run('document.querySelector(".conversation-history").open=true');assert(await run('document.querySelector(".history-messages").textContent.includes("在哪碰面")'),'earlier replies remain available');
 // Editing the opening invalidates later replies and cancels any pending feedback.
 await route('u/I01/reply');await run('document.querySelector("[data-edit]").click()');
 assert(await run('lessonState("I01").sent.slice(1).every(x=>!x)'));
 await send('好呀');await route('home');await delay(650);assert(await run('!document.querySelector(".pragmatic-feedback")&&!chatRevealTimer'),'no stale feedback after navigation');
 await route('u/I01/reply');await until('!document.querySelector(".reply-result").hidden');assert(await run('document.querySelector(".pragmatic-feedback").dataset.status==="suggestion"'));
 await run('document.querySelector("[data-edit]").click()');await send('三点行，在哪碰头？');await until('!document.querySelector(".reply-result").hidden');assert(await run('document.querySelector(".pragmatic-feedback").dataset.status==="fit"'),'editing replaces the earlier feedback');
 // Reduced motion shows the result immediately without a blocking delay.
 await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await route('u/C02/reply');await send('谢谢');
 assert(await run('!document.querySelector(".reply-result").hidden&&!document.querySelector(".chat-arrive")&&document.querySelector(".pragmatic-feedback").dataset.status==="fit"'));
 await cmd('Page.reload');await until('!!document.querySelector(".pragmatic-feedback")');assert(await run('document.querySelector(".pragmatic-feedback").dataset.status==="fit"'),'saved answer evaluates consistently after refresh');
 // Voice controls keep only the primary action open; import and privacy remain accessible.
 await run('document.querySelector("[data-edit]").click();document.querySelector("[data-medium=voice]").click()');
 assert(await run('!document.querySelector(".voice-options").open&&!!document.querySelector("#transcribe-file")&&!!document.querySelector("[data-voice=record]")'));
 assert(await run('!document.querySelector(".partner.chat-arrive")'));
 assert(await run('document.documentElement.scrollWidth<=390'));
 assert.deepEqual(errors,[]);console.log('PASS: current-turn chat; timed feedback; edit and navigation cancellation; collapsed history; reduced motion; reload; compact voice; 390px layout. Final-turn app height: '+height+'px');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{clearTimeout(deadline);browser.kill();app.close()});
