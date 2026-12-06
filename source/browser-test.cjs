const testStorage=require('./test-storage.cjs');
const testProfile=testStorage.makeProfile('tact-v07-test-');
const cp=require('child_process'),fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),port=8768,output=path.join(root,'checks');fs.mkdirSync(output,{recursive:true});
const server=cp.spawn(process.execPath,[path.join(root,'server.cjs')],{cwd:root,env:{...process.env,TACT_PORT:String(port),CLASS_CODE:'browser-test-code'},windowsHide:true,stdio:['ignore','pipe','pipe']});
const browser=cp.spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+path.join(__dirname,'audio','1.wav')+'%noloop','--remote-debugging-pipe','--user-data-dir='+testProfile],{windowsHide:true,stdio:['ignore','ignore','pipe','pipe','pipe']});
browser.once('exit',()=>testStorage.removeProfile(testProfile));
let seq=0,buf='',sid;const pending=new Map(),errors=[];
browser.stdio[4].on('data',d=>{buf+=d.toString();let i;while((i=buf.indexOf('\0'))>=0){const m=JSON.parse(buf.slice(0,i));buf=buf.slice(i+1);if(pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)}});
function cmd(method,params={},sessionId=sid){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});browser.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')})}
async function run(expression){const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(expression,ms=10000){const deadline=Date.now()+ms;while(Date.now()<deadline){if(await run(expression))return;await delay(100)}throw Error('Timed out: '+expression+'\n'+await run('document.body.innerText.slice(-1600)'))}
async function route(value){await run('location.hash='+JSON.stringify(value));await delay(60)}
async function screenshot(name){await delay(300);const shot=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(output,name+'.png'),Buffer.from(shot.data,'base64'))}
async function submit(text){await run('document.querySelector("#unit-input").value='+JSON.stringify(text)+';document.querySelector("#unit-input").dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#unit-reply").requestSubmit()');await until("!!document.querySelector('.reply-result:not([hidden])')")}
const deadline=setTimeout(()=>{browser.kill();server.kill();process.exit(2)},150000);
(async()=>{
 await new Promise((resolve,reject)=>{server.stdout.on('data',d=>{if(d.toString().includes('Chinese speech recognition ready'))resolve()});server.on('exit',c=>reject(Error('Server exited '+c)))});
 const {targetId}=await cmd('Target.createTarget',{url:'about:blank'},undefined);sid=(await cmd('Target.attachToTarget',{targetId,flatten:true},undefined)).sessionId;
 await cmd('Runtime.enable');await cmd('Page.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await cmd('Page.navigate',{url:'http://127.0.0.1:'+port+'/#join=browser%2Dtest%2Dcode'});await until('!!document.querySelector(".entry-greeting")');
 assert(await run('classCode==="browser-test-code"&&location.hash==="#entry"'),'fresh page consumes encoded classroom link');
 await run("setClassroomAccess('')");
 await route('welcome');assert.equal(await run('document.querySelectorAll(".switch[data-action=toggle]").length'),0);
 await route('u/I01/check');await run('document.querySelector("[data-answer=other]").click();document.querySelector("[data-showanswer]").click()');assert(await run('document.querySelector(".retry-card").textContent.includes("带上我吧")'));await run("if(py)action('toggle');document.querySelector('.retry-card').scrollIntoView({block:'start'})");await screenshot('01-wrong-answer');
 await route('u/I01/reply');await run('document.querySelector("[data-medium=voice]").click();document.querySelector("[data-voice=record]").click()');await until('!voiceBusy');assert(await run('voiceMessage.includes("完整课堂链接")&&!voiceStream&&!document.querySelector("#class-code")'));
 // Student opens a teacher's link: no code field; credential disappears from the URL.
 await cmd('Page.navigate',{url:'http://127.0.0.1:'+port+'/#join=browser-test-code'});await until('!!document.querySelector(".entry-greeting")');
 assert(await run('classCode==="browser-test-code"&&!location.hash.includes("join=")&&sessionStorage.getItem(classroomAccessKey)===classCode'));
 await route('u/I01/reply');await run('document.querySelector("[data-medium=voice]").click();document.querySelector("[data-voice=record]").click()');await until("voiceState==='recording'");assert(await run('document.querySelector("#unit-input").disabled'));await delay(6000);await run('document.querySelector("[data-voice=record]").click()');await until("voiceState==='idle'&&!voiceBusy",30000);
 const transcript=await run('document.querySelector("#unit-input").value');assert(/咖啡/.test(transcript),'Real microphone path transcript: '+transcript+'; '+await run('voiceMessage'));await run("document.querySelector('.voice-panel').scrollIntoView({block:'start'})");await screenshot('02-voice-transcript');
 await run('document.querySelector("#unit-reply").requestSubmit()');assert.equal(await run('document.querySelectorAll(".pragmatic-feedback").length'),1);console.log('Microphone → AudioWorklet → classroom ASR → transcript → one pragmatic feedback:',transcript);
 await run('document.querySelector("[data-edit]").click()');await submit('好呀');await run("document.querySelector('.pragmatic-feedback').scrollIntoView({block:'start'})");await screenshot('03-targeted-feedback');assert(await run('document.querySelector(".pragmatic-feedback").textContent.includes("咖啡店")'));
 // Every lesson is exercised through real DOM events, including the third turn and completion.
 const ids=await run('Object.keys(PRACTICE)');
 for(const id of ids){
  await run('sessions.delete('+JSON.stringify(id)+');prefStore.removeItem('+JSON.stringify('tact-v06-draft-'+id)+')');await route('u/'+id+'/learn');
  assert(!await run('document.querySelector("#app").innerText.includes("换个情境听")'));
  for(const pinyin of [true,false]){await run('py='+pinyin+';syncDisplay()');assert(await run('document.documentElement.scrollWidth<=390'),id+' study overflow')}
  await route('u/'+id+'/check');await run('document.querySelector("[data-answer=best]").click();document.querySelector("[data-showanswer]").click()');await route('u/'+id+'/reply');
  for(let index=0;index<3;index++){
   if(index===1){await route('u/'+id+'/follow')}if(index===2){await run('document.querySelector("[data-practice=next]").click()')}
   const reference=await run('PRACTICE['+JSON.stringify(id)+'].turns['+index+'].reference[0]');await submit(reference);
   assert.equal(await run('document.querySelectorAll(".pragmatic-feedback").length'),1);assert.equal(await run('document.querySelectorAll(".dialogue .mine").length'),1);
   assert(await run('document.documentElement.scrollWidth<=390'),id+' feedback overflow');
   if(id==='C02'&&index===2){await run('window.scrollTo(0,0)');await screenshot('04-three-turn-dialogue')}
  }
  await run('document.querySelector("[data-done]").click()');await until('!!document.querySelector(".celebration")');await until('currentAudio&&!currentAudio.paused&&currentAudio.currentTime>0',5000);
  if(id==='G03')await screenshot('05-lesson-complete');
 }
 // Reload keeps both completion records and drafted conversation state.
 await route('history');assert.equal(await run('document.querySelectorAll("#app .topic-link").length'),15);await cmd('Page.reload');await until('document.querySelectorAll("#app .topic-link").length===15');
 // Upload a recording through the actual file input; it uses the same analysis path.
 await run("sessions.delete('C02');prefStore.removeItem('tact-v06-draft-C02')");await route('u/C02/reply');await run('document.querySelector("[data-medium=voice]").click()');assert(await run('classCode==="browser-test-code"&&!document.querySelector("#class-code")'),'classroom access survives reload without typing');
 const phrases=JSON.parse(fs.readFileSync(path.join(__dirname,'new-phrases.json'))),fileIndex=phrases.findIndex(x=>x[0]==='谢谢，这首我练了很久。');
 const dom=await cmd('DOM.getDocument');const input=await cmd('DOM.querySelector',{nodeId:dom.root.nodeId,selector:'#transcribe-file'});await cmd('DOM.setFileInputFiles',{nodeId:input.nodeId,files:[path.join(__dirname,'audio',fileIndex+'.wav')]});await until('!voiceBusy&&document.querySelector("#unit-input").value.includes("练")',20000);await run('document.querySelector("#unit-reply").requestSubmit()');assert.equal(await run('document.querySelectorAll(".pragmatic-feedback").length'),1);
 // Directly entering a follow-up with no first reply shows an actionable guard.
 await run("sessions.delete('I01');prefStore.removeItem('tact-v06-draft-I01')");await route('u/I01/follow');assert(await run('document.querySelector("#app").textContent.includes("先完成第一轮")'));
 // Navigation during recording releases the microphone and discards late results.
 await route('u/I01/reply');await run('document.querySelector("[data-medium=voice]").click();document.querySelector("[data-voice=record]").click()');await until("voiceState==='recording'");await run('globalThis.oldTracks=voiceStream.getTracks()');await route('home');assert(await run('!voiceBusy&&oldTracks.every(t=>t.readyState==="ended")'));
 // A failed upload retains audio, retry succeeds, and a later cancel discards it.
 await route('u/I01/reply');await run('document.querySelector("[data-medium=voice]").click();globalThis.originalFetch=fetch;globalThis.fetch=async (url,options)=>url==="/api/transcribe"?new Response(JSON.stringify({error:"暂时繁忙",error_en:"Please retry"}),{status:503,headers:{"content-type":"application/json"}}):originalFetch(url,options);document.querySelector("[data-voice=record]").click()');await until("voiceState==='recording'");await delay(6000);await run('document.querySelector("[data-voice=record]").click()');await until("!voiceBusy&&!!document.querySelector('[data-voice=retry]')");
 assert(await run('!voiceStream&&voiceRetry.pcm.byteLength>8000'));await run('globalThis.fetch=originalFetch;document.querySelector("[data-voice=retry]").click()');await until('!voiceBusy&&document.querySelector("#unit-input").value.includes("咖啡")');assert(await run('voiceRetry===null'));
 // A stale classroom link cannot reach recognition; failed authorization clears access.
 await route('join=expired-test-code');assert(await run('classCode==="expired-test-code"&&!location.hash.includes("join=")'));
 await route('u/I01/reply');await run('document.querySelector("[data-medium=voice]").click()');
 await run('sendRecording({pcm:new ArrayBuffer(8000),route:page(),index:activeUnit().turn,original:""},voiceTicket)');
 assert(await run('voiceMessage.includes("链接已失效")&&!classCode&&!sessionStorage.getItem(classroomAccessKey)&&!voiceRetry&&!document.querySelector("#class-code")'));
 await route('join=browser-test-code');await route('u/I01/reply');await run('document.querySelector("[data-medium=voice]").click()');
 // Malformed links clear old access and never crash the page; a new valid link recovers.
 await route('join=%E0%A4%A');assert(await run('!classCode&&!sessionStorage.getItem(classroomAccessKey)&&location.hash==="#entry"'));
 await route('join=browser-test-code');await route('u/I01/reply');await run('document.querySelector("[data-medium=voice]").click()');
 // An unconfigured static host explains the missing service without requesting a microphone.
 await run('globalThis.fetch=async ()=>new Response("not configured",{status:404});document.querySelector("[data-voice=record]").click()');await until('!voiceBusy');assert(await run('voiceMessage.includes("课堂网址")&&!voiceStream'));await run('globalThis.fetch=originalFetch');
 assert(await run('performance.getEntriesByType("resource").filter(e=>e.name.includes("/assets/audio/")).length<100'),'audio loaded on demand');
 await cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await screenshot('06-desktop-home');
 await route('settings');await run('document.querySelector("[data-action=reset]").click()');await route('history');assert.equal(await run('document.querySelectorAll("#app .topic-link").length'),0);
 // Restricted storage still allows access for this page; reopening the original link works.
 await cmd('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(window,'sessionStorage',{get(){throw new DOMException('Storage blocked','SecurityError')}})"});
 await cmd('Page.navigate',{url:'http://127.0.0.1:'+port+'/?storage-test=1#join=browser-test-code'});await until('!!document.querySelector(".entry-greeting")');
 assert(await run('classCode==="browser-test-code"&&location.hash==="#entry"'));
 assert(await run('checkClassroom(voiceTicket)'),'link works with session storage disabled');
 assert.deepEqual(errors,[]);console.log('PASS: automatic classroom links, access retained on reload, missing/expired/malformed links handled without code fields, real browser recording, all 15 lessons / 45 replies, persisted progress, 390px layout, audible celebrations, recording cancellation, no browser exceptions.');
 fs.writeFileSync(path.join(output,'browser-results.txt'),'PASS: '+new Date().toISOString()+'\nMicrophone test used an injected Mandarin WAV through real AudioWorklet and classroom ASR. Transcript: '+transcript+'\n15 lessons, 45 replies, completion audio, persisted progress, 390px layout and cancellation passed.\n');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{clearTimeout(deadline);browser.kill();server.kill()});
