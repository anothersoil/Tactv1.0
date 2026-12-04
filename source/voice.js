let voiceBusy=false,voiceTicket=0,voiceStream=null,voiceRecorder=null,voiceTimer=null,voiceAbort=null;
let voiceState='idle',voiceMessage='',voiceContext=null,voiceRetry=null,classCode='',needsClassCode=false;
// Classroom links carry only the shared classroom credential, never cloud API keys.
// Consume the URL fragment before first render; retain access across reloads in this tab.
const classroomAccessKey='tact-classroom-access-v1';
function validClassroomAccess(value){return typeof value==='string'&&/^[\x20-\x7e]{1,128}$/.test(value)&&value.trim()===value}
function setClassroomAccess(value){
 classCode=validClassroomAccess(value)?value:'';
 try{if(classCode)window.sessionStorage.setItem(classroomAccessKey,classCode);else window.sessionStorage.removeItem(classroomAccessKey)}catch{}
}
function consumeClassroomLink(){
 if(!location.hash.startsWith('#join='))return false;
 let value='';try{value=decodeURIComponent(location.hash.slice(6))}catch{}
 setClassroomAccess(value);
 window.history.replaceState(null,'',location.pathname+location.search+'#entry');
 return true;
}
try{const saved=window.sessionStorage.getItem(classroomAccessKey);if(validClassroomAccess(saved))classCode=saved}catch{}
consumeClassroomLink();
// The page and speech API share the classroom HTTPS origin. No student model download.
function speechBox(){
 return '<section class="voice-panel"><p>'+bi('点击开始录音，说一句中文，再点结束。核对识别文字后，发送查看解析。','Record a Chinese reply, then stop. Check the transcript and send it for feedback.')+'</p>'+'<button type="button" class="secondary" data-voice="record" '+(voiceState==='transcribing'||voiceState==='requesting'?'disabled':'')+'>'+bi(voiceState==='recording'?'■ 结束录音，转成文字':'🎙 开始录音（最多30秒）',voiceState==='recording'?'■ Stop and transcribe':'🎙 Start recording (up to 30 seconds)')+'</button><label>'+bi('或选择一段录音','Or choose an audio recording')+'<input type="file" id="transcribe-file" accept="audio/*" '+(voiceBusy?'disabled':'')+'></label><p id="voice-status" class="voice-status '+(voiceBusy?'voice-live':'')+'" role="status" aria-live="polite">'+esc(voiceMessage||'准备好后开始。 Ready when you are.')+'</p>'+(voiceBusy?'<button type="button" class="textbtn" data-voice="cancel">'+bi('取消','Cancel')+'</button>':'')+(voiceRetry&&!voiceBusy?'<button type="button" class="secondary" data-voice="retry">'+bi('重试这段录音','Retry this recording')+'</button>':'')+'<p class="small">'+bi('录音会经课堂服务发送给语音识别服务。本应用不保存录音；解析针对文字内容，不评价发音。','Audio is sent through the classroom server to its speech recognition service. This app does not save recordings. Feedback covers text, not pronunciation.')+'</p></section>';
}
function voiceStatus(state,message){voiceState=state;voiceMessage=message;render()}
function releaseMic(){clearTimeout(voiceTimer);voiceRecorder?.node?.disconnect();voiceRecorder?.source?.disconnect();voiceRecorder=null;voiceStream?.getTracks().forEach(t=>t.stop());voiceStream=null;const ctx=voiceContext;voiceContext=null;if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{})}
function endDictation(){voiceTicket++;voiceAbort?.abort();voiceAbort=null;releaseMic();voiceRetry=null;voiceBusy=false;voiceState='idle'}
function voiceError(e){
 if(e.name==='NotAllowedError'||e.name==='SecurityError')return '请允许麦克风权限，并从老师发来的 HTTPS 链接打开网页。 Please allow the microphone and use your teacher’s HTTPS link.';
 if(e.name==='NotFoundError')return '没有找到麦克风，可选择录音文件或输入文字。 No microphone found. Choose an audio file or type your reply.';
 if(e.name==='NotReadableError')return '麦克风可能被其他应用占用，请关闭占用后重试。 Microphone is busy. Close other recording apps and retry.';
 if(e.name==='AbortError'||e.name==='TimeoutError')return '连接超时，可以重试这段录音。 Connection timed out. You can retry this recording.';
 if(e instanceof TypeError)return '暂时连不上课堂语音服务，请检查网络后重试。 Cannot reach the classroom speech service. Check your connection and retry.';
 return e.message||'无法识别这段录音，请重试。 Could not transcribe this recording. Please retry.';
}
async function checkClassroom(ticket){
 if(location.protocol==='file:')throw Error('请打开老师提供的课堂网址使用语音。 Open your teacher’s classroom link to use voice input.');
 const response=await fetch('/api/health',{signal:AbortSignal.timeout(8000),cache:'no-store'});
 if(!response.headers.get('content-type')?.includes('application/json'))throw Error('这个链接尚未连接课堂语音服务，请向老师获取课堂网址。 This link has no classroom speech service. Ask your teacher for the classroom URL.');
 const data=await response.json();if(ticket!==voiceTicket)return false;
 if(data.app!=='tact-v07')throw Error('课堂语音服务需要更新，请告知老师。 Please ask your teacher to update the speech service.');
 needsClassCode=!!data.requiresClassCode;
 if(!response.ok||!data.ready)throw Error('课堂语音服务正在启动，请稍后重试。 The classroom speech service is starting. Please retry shortly.');
 if(needsClassCode&&!classCode)throw Error('请重新打开老师发来的完整课堂链接，再开始录音；也可以先用文字回答。 Open your teacher’s full classroom link to record, or type your reply for now.');
 return true;
}
async function pcmFromBuffer(buffer){
 if(buffer.duration>30.1)throw Error('每次最多录制30秒，请选更短的一段。 Use a recording of up to 30 seconds.');
 if(buffer.duration<0.25)throw Error('录音太短，请说完一句后再结束。 Please finish a short sentence before stopping.');
 const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 const offline=new Offline(1,Math.min(480000,Math.ceil(buffer.duration*16000)),16000),source=offline.createBufferSource();source.buffer=buffer;source.connect(offline.destination);source.start();
 const samples=(await offline.startRendering()).getChannelData(0),pcm=new ArrayBuffer(samples.length*2),view=new DataView(pcm);let energy=0;
 samples.forEach((n,i)=>{energy+=n*n;view.setInt16(i*2,Math.max(-32768,Math.min(32767,Math.round(n*32767))),true)});
 if(Math.sqrt(energy/samples.length)<0.0015)throw Error('没有听到清楚的声音，请靠近麦克风重试。 No clear audio. Move closer to the microphone and try again.');
 return pcm;
}
async function sendRecording(recording,ticket){
 if(ticket!==voiceTicket)return;voiceBusy=true;voiceRetry=recording;voiceStatus('transcribing','正在识别，同学较多时请稍等…… Transcribing; please wait if the class is busy…');
 const controller=new AbortController();voiceAbort=controller;const timeout=setTimeout(()=>controller.abort(),90000);
 try{
  const response=await fetch('/api/transcribe',{method:'POST',headers:{'Content-Type':'application/octet-stream',...(classCode?{'X-Class-Code':classCode}:{})},body:recording.pcm,signal:controller.signal});
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error('课堂语音服务暂时不可用，请稍后重试。 Speech service unavailable. Please retry shortly.');
  const data=await response.json();if(ticket!==voiceTicket)return;
  if(response.status===401){needsClassCode=true;setClassroomAccess('');voiceRetry=null;throw Error('课堂链接已失效，请向老师获取新的完整链接；也可以先用文字回答。 This classroom link is no longer valid. Ask your teacher for a new link, or type your reply.');}
  if(!response.ok){if(response.status===422)voiceRetry=null;throw Error([data.error,data.error_en].filter(Boolean).join(' ')||'识别失败，请重试。 Transcription failed. Please retry.')}
  if(page()!==recording.route||activeUnit()?.turn!==recording.index)return;
  const transcript=String(data.text||'').replace(/<\|[^|]*\|>/g,'').trim();if(!transcript){voiceRetry=null;throw Error('没有识别到文字，请再说一句。 No words recognised. Please record again.')}
  const a=activeUnit();a.s.drafts[recording.index]=(recording.original+transcript).slice(0,300);savePractice(a.u.id);voiceRetry=null;voiceBusy=false;
  voiceStatus('idle','已转成文字。请核对或修改，再发送查看解析。 Transcript ready. Check or edit it, then send for feedback.');
 }catch(e){if(ticket===voiceTicket){voiceBusy=false;voiceStatus('idle',voiceError(e))}}finally{clearTimeout(timeout);if(ticket===voiceTicket){voiceAbort=null;voiceBusy=false}}
}
async function stopCapture(ticket,route,index,original){
 const recorder=voiceRecorder,ctx=voiceContext;if(!recorder||recorder.stopping)return;recorder.stopping=true;clearTimeout(voiceTimer);voiceStatus('transcribing','正在整理录音…… Preparing your recording…');
 try{
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('录音中断，请重新录制。 Recording interrupted. Please try again.')),3000);recorder.finished=()=>{clearTimeout(timer);resolve()};recorder.node.port.postMessage('stop')});
  if(ticket!==voiceTicket)return;
  const count=recorder.chunks.reduce((n,c)=>n+c.length,0),buffer=ctx.createBuffer(1,Math.max(1,Math.min(count,Math.floor(ctx.sampleRate*30))),ctx.sampleRate),channel=buffer.getChannelData(0);let offset=0;
  for(const chunk of recorder.chunks){const size=Math.min(chunk.length,channel.length-offset);if(size<=0)break;channel.set(chunk.subarray(0,size),offset);offset+=size}
  releaseMic();const pcm=await pcmFromBuffer(buffer);await sendRecording({pcm,route,index,original},ticket);
 }catch(e){if(ticket===voiceTicket){releaseMic();voiceBusy=false;voiceStatus('idle',voiceError(e))}}
}
async function recordLocal(){
 if(voiceState==='recording'){voiceRecorder?.stop();return}if(voiceBusy)return;
 const a=activeUnit();if(!a)return;endDictation();const ticket=voiceTicket,route=page(),index=a.turn,original=a.s.drafts[index];
 if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode){voiceStatus('idle','请用新版 Chrome、Edge 或 Safari 打开老师的 HTTPS 课堂链接，也可输入文字。 Use current Chrome, Edge or Safari with your teacher’s HTTPS link, or type your reply.');return}
 voiceBusy=true;voiceStatus('requesting','正在准备麦克风，请允许录音权限…… Preparing microphone; please allow access…');
 try{
  const ctx=new (window.AudioContext||window.webkitAudioContext)();voiceContext=ctx;await ctx.resume();
  if(!await checkClassroom(ticket))return;if(ticket!==voiceTicket)return;
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}});
  if(ticket!==voiceTicket){stream.getTracks().forEach(t=>t.stop());return}voiceStream=stream;
  await ctx.audioWorklet.addModule('recorder-worklet.js');if(ticket!==voiceTicket)return;
  const source=ctx.createMediaStreamSource(stream),node=new AudioWorkletNode(ctx,'tact-recorder'),recorder={node,source,chunks:[],stopping:false};voiceRecorder=recorder;
  node.port.onmessage=e=>{if(ticket!==voiceTicket)return;if(e.data.samples){recorder.chunks.push(e.data.samples);recorder.count=(recorder.count||0)+e.data.samples.length;if(recorder.count>=ctx.sampleRate*30&&!recorder.stopping)recorder.stop()}if(e.data.done)recorder.finished?.()};
  node.onprocessorerror=()=>{if(ticket===voiceTicket){endDictation();voiceStatus('idle','录音中断，请重新开始。 Recording interrupted. Please try again.')}};
  recorder.stop=()=>stopCapture(ticket,route,index,original);source.connect(node);node.connect(ctx.destination);
  voiceTimer=setTimeout(recorder.stop,30000);voiceStatus('recording','正在录音……说完请点“结束录音”。 Recording… tap Stop when finished.');
 }catch(e){if(ticket===voiceTicket){endDictation();voiceStatus('idle',voiceError(e))}}
}
async function transcribeAudio(blob,ticket,route,index,original){
 voiceBusy=true;voiceStatus('transcribing','正在读取录音…… Reading your recording…');let ctx;
 try{
  if(blob.size>20*1024*1024)throw Error('请选择20MB以内、30秒以内的录音。 Choose a recording under 20 MB and 30 seconds.');
  if(!await checkClassroom(ticket))return;
  ctx=new (window.AudioContext||window.webkitAudioContext)();let buffer;try{buffer=await ctx.decodeAudioData(await blob.arrayBuffer())}catch{throw Error('浏览器无法读取这个录音格式，请改用网页录音按钮。 This audio format cannot be read. Use the recording button instead.')}
  await sendRecording({pcm:await pcmFromBuffer(buffer),route,index,original},ticket);
 }catch(e){if(ticket===voiceTicket){voiceBusy=false;voiceStatus('idle',voiceError(e))}}finally{if(ctx)await ctx.close().catch(()=>{});if(ticket===voiceTicket)voiceBusy=false}
}
function startDictation(){recordLocal()}
document.addEventListener('input',e=>{if(e.target.id==='unit-input')voiceRetry=null});
document.addEventListener('click',e=>{const b=e.target.closest('[data-voice]');if(!b)return;if(b.dataset.voice==='record')recordLocal();else if(b.dataset.voice==='retry'&&voiceRetry){const retry=voiceRetry;if(page()===retry.route&&activeUnit()?.turn===retry.index&&!voiceBusy)sendRecording(retry,voiceTicket)}else{endDictation();voiceStatus('idle','已取消，可以重新录音。 Cancelled. You can record again.')}});
document.addEventListener('change',async e=>{if(e.target.id!=='transcribe-file'||!e.target.files[0]||voiceBusy)return;const a=activeUnit();if(!a)return;const file=e.target.files[0];endDictation();await transcribeAudio(file,voiceTicket,page(),a.turn,a.s.drafts[a.turn])});
window.addEventListener('hashchange',()=>{endDictation();voiceMessage=''});
window.addEventListener('pagehide',()=>endDictation());

// Every render consumes a new classroom link before route fallback can replace it.
const renderClassroomPage=render;
render=function(){if(consumeClassroomLink()){endDictation();voiceMessage=''}renderClassroomPage()};
