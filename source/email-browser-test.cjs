const testStorage=require('./test-storage.cjs');
const testProfile=testStorage.makeProfile('tact-email-test-');
const cp=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {createClassroomServer}=require('../server.cjs');
const port=8769,root=path.resolve(__dirname,'..');let deliveries=[],time=Date.now();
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
(async()=>{
 await new Promise(resolve=>app.start().once('listening',resolve));
 const {targetId}=await cmd('Target.createTarget',{url:'about:blank'},undefined);sid=(await cmd('Target.attachToTarget',{targetId,flatten:true},undefined)).sessionId;
 await cmd('Runtime.enable');await cmd('Page.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await cmd('Page.navigate',{url:'http://127.0.0.1:'+port+'/#join=browser-test-code'});await until('emailChecked&&emailAvailable');
 assert(!await run('document.body.textContent.includes("123456")'));
 await run('document.querySelector("[data-action=login]").click()');await until('!!document.querySelector("#emailform")');await input('email','student@example.test');await run('document.querySelector("#emailform").requestSubmit()');await until('page()==="verify"&&!emailBusy');
 assert.equal(deliveries.length,1);assert.equal(deliveries[0].email,'student@example.test');assert(!await run('document.cookie.includes("tact_email_pending")'),'challenge cookie is HttpOnly');
 assert(await run('document.querySelector("[data-email=resend]").disabled'));assert(!await run('document.body.textContent.includes('+JSON.stringify(deliveries[0].code)+')'));
 const good=deliveries[0].code;await submitCode(good==='000000'?'000001':'000000');assert(await run('emailMessage.includes("不正确")'));assert.equal(await run('page()'),'verify');
 await cmd('Page.reload');await until('emailChecked&&emailPending');assert.equal(await run('emailAddress'),'student@example.test');await submitCode(good);await until('page()==="home"');
 assert.equal(await run('emailUser'),'student@example.test');assert(!await run('document.cookie.includes("tact_email_session")'),'login cookie is HttpOnly');
 await route('settings');assert(await run('document.body.textContent.includes("已验证邮箱")'));await cmd('Page.reload');await until('emailChecked&&emailUser==="student@example.test"');
 assert(await run('document.documentElement.scrollWidth<=390'),'email settings fits mobile');
 fs.mkdirSync(path.join(root,'checks'),{recursive:true});const shot=await cmd('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(root,'checks','email-verified.png'),Buffer.from(shot.data,'base64'));
 await run('document.querySelector("[data-email=logout]").click()');await until('!emailBusy&&!emailUser');await cmd('Page.reload');await until('emailChecked');assert.equal(await run('emailUser'),'');
 await route('auth');await input('email','second@example.test');await run('document.querySelector("#emailform").requestSubmit()');await until('page()==="verify"&&!emailBusy');const expired=deliveries.at(-1).code;
 time+=600001;await submitCode(expired);assert(await run('emailMessage.includes("过期")&&!emailPending'));
 // Move only the client countdown forward for the test; the server clock already passed cooldown.
 await run('emailRetryAt=0;render();document.querySelector("[data-email=resend]").click()');await until('!emailBusy&&emailPending');assert.equal(deliveries.length,3);assert.equal(await run('document.querySelector("#code").value'),'','resend clears the old code');
 await submitCode(deliveries.at(-1).code);await until('page()==="home"');
 // Error responses never navigate to success or present the demo code.
 await route('settings');await run('document.querySelector("[data-email=logout]").click()');await until('!emailBusy');await route('auth');
 await run('globalThis.originalEmailFetch=fetch;globalThis.fetch=async (url,options)=>url==="/api/auth/request"?new Response(JSON.stringify({code:"MAIL_UNAVAILABLE",error:"邮件暂时发送失败"}),{status:503,headers:{"content-type":"application/json"}}):originalEmailFetch(url,options)');
 await input('email','failure@example.test');await run('document.querySelector("#emailform").requestSubmit()');await until('!emailBusy');assert.equal(await run('page()'),'auth');assert(await run('emailMessage.includes("发送失败")'));await run('globalThis.fetch=originalEmailFetch');
 assert.deepEqual(errors,[]);console.log('PASS: browser requests code, rejects wrong/expired codes, refresh resumes challenge, correct code verifies, login survives refresh, logout works, resend clears code, failures stay visible, mobile layout and no JavaScript errors. Delivery was injected; no real emails sent.');
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{clearTimeout(deadline);browser.kill();app.close()});
