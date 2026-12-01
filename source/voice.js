let voiceBusy=false,voiceTicket=0,voiceStream=null,voiceRecorder=null,voiceTimer=null,voiceAbort=null,localSpeech=null;
let voiceState='idle',voiceMessage='';
const localOrigin=location.protocol==='http:'&&['127.0.0.1','localhost'].includes(location.hostname);
async function checkLocalSpeech(){
 if(!localOrigin)return false;
 try{const r=await fetch('/api/health',{signal:AbortSignal.timeout(4000)});const j=await r.json();localSpeech=!!j.ready;return localSpeech}catch{localSpeech=false;return false}
}
function speechBox(){
 const available=!!(window.SpeechRecognition||window.webkitSpeechRecognition);
 return '<section class="voice-panel"><p>'+bi(localOrigin?'点击开始录音，说一句中文，再点结束。识别后核对文字，点击发送即可查看解析。':'使用文件夹中的“启动言宜”可开启本地中文识别。也可以尝试浏览器听写，或使用中文输入法的麦克风。',localOrigin?'Record a Chinese reply, then stop. Check the transcript and send it for feedback.':'Open “启动言宜” in the folder for local recognition. Browser or keyboard dictation may also be available.')+'</p>'+(localOrigin?'<button type="button" class="secondary" data-voice="record" '+(voiceState==='transcribing'||voiceState==='requesting'?'disabled':'')+'>'+bi(voiceState==='recording'?'■ 结束录音，转成文字':'🎙 开始录音（最多30秒）',voiceState==='recording'?'■ Stop and transcribe':'🎙 Start recording (up to 30 seconds)')+'</button><label>'+bi('或选择一段录音','Or choose an audio recording')+'<input type="file" id="transcribe-file" accept="audio/*" '+(voiceBusy?'disabled':'')+'></label>':available?'<button type="button" class="secondary" data-voice="browser">'+bi(dictation?'结束听写':'开始浏览器听写',dictation?'Stop dictation':'Start browser dictation')+'</button>':'')+'<p id="voice-status" class="voice-status '+(voiceBusy?'voice-live':'')+'" role="status" aria-live="polite">'+esc(voiceMessage||'准备好后开始。 Ready when you are.')+'</p>'+(voiceBusy?'<button type="button" class="textbtn" data-voice="cancel">'+bi('取消','Cancel')+'</button>':'')+'<p class="small">'+bi(localOrigin?'录音仅在本机识别；解析针对识别后的表达内容。':'请核对识别文字。解析针对表达内容，不评价发音。',localOrigin?'Recognition stays on this computer. Feedback analyses the transcribed content.':'Check the transcript. Feedback covers content, not pronunciation.')+'</p></section>';
}
function voiceStatus(state,message){voiceState=state;voiceMessage=message;render();}
function endDictation(){
 voiceTicket++;clearTimeout(voiceTimer);voiceAbort?.abort();voiceAbort=null;
 if(dictation){const d=dictation;dictation=null;try{d.abort()}catch{}}
 if(voiceRecorder&&voiceRecorder.state!=='inactive'){try{voiceRecorder.stop()}catch{}}
 voiceRecorder=null;voiceStream?.getTracks().forEach(t=>t.stop());voiceStream=null;voiceBusy=false;voiceState='idle';
}
function voiceError(e){
 if(e.name==='NotAllowedError'||e.name==='SecurityError')return '麦克风权限未开启。请点地址栏的权限图标，允许麦克风后重试。 Microphone permission is required.';
 if(e.name==='NotFoundError')return '没有找到麦克风。请连接麦克风，或选择录音文件。 No microphone found.';
 if(e.name==='NotReadableError')return '麦克风可能被其他应用占用。关闭占用后重试。 Microphone is busy.';
 if(e.name==='TimeoutError')return '识别用时较长，请重试一段更短的录音。 Recognition timed out; try a shorter recording.';
 return e.message||'录音识别失败，请重试。 Recording could not be transcribed.';
}
async function transcribeAudio(blob,ticket,route,index,original){
 if(ticket!==voiceTicket)return;
 voiceBusy=true;voiceStatus('transcribing','正在把录音转成文字…… Transcribing your recording…');
 let ctx;
 try{
  if(blob.size>20*1024*1024)throw Error('请选择20MB以内、30秒以内的录音。 Choose a recording under 20 MB and 30 seconds.');
  ctx=new (window.AudioContext||window.webkitAudioContext)();
  const buffer=await ctx.decodeAudioData(await blob.arrayBuffer());
  if(buffer.duration>30.6)throw Error('录音超过30秒，请选更短的一段。 Please use a recording of up to 30 seconds.');
  if(buffer.duration<0.25)throw Error('录音太短，请说完一句后再结束。 The recording is too short.');
  const offline=new OfflineAudioContext(1,Math.ceil(buffer.duration*16000),16000),src=offline.createBufferSource();src.buffer=buffer;src.connect(offline.destination);src.start();
  const mono=(await offline.startRendering()).getChannelData(0),pcm=new ArrayBuffer(mono.length*2),view=new DataView(pcm);let energy=0;
  mono.forEach((n,i)=>{energy+=n*n;view.setInt16(i*2,Math.max(-32768,Math.min(32767,Math.round(n*32767))),true)});
  if(Math.sqrt(energy/mono.length)<0.0015)throw Error('录音中声音太小或没有声音，请靠近麦克风重试。 No clear audio; move closer and try again.');
  if(ticket!==voiceTicket)return;
  voiceAbort=new AbortController();const timeout=setTimeout(()=>voiceAbort?.abort(),90000);
  let res;try{res=await fetch('/api/transcribe',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:pcm,signal:voiceAbort.signal})}finally{clearTimeout(timeout)}
  const data=await res.json();if(!res.ok)throw Error(data.error||'本地语音识别暂不可用。 Local recognition is unavailable.');
  if(ticket!==voiceTicket||page()!==route||activeUnit()?.turn!==index)return;
  const transcript=String(data.text||'').replace(/<\|[^|]*\|>/g,'').trim();
  if(!transcript)throw Error('没有识别出文字，请再清楚地说一句。 No words recognised; please try again.');
  const a=activeUnit();a.s.drafts[index]=(original+transcript).slice(0,300);savePractice(a.u.id);voiceBusy=false;
  voiceStatus('idle','已转成文字。请检查下方内容，确认后发送查看解析。 Transcript ready. Check it below, then send.');
 }catch(e){if(ticket===voiceTicket){voiceBusy=false;voiceStatus('idle',e.name==='AbortError'?'识别已取消或超时，请重试。 Recognition cancelled or timed out.':voiceError(e))}}
 finally{if(ctx)await ctx.close().catch(()=>{});if(ticket===voiceTicket){voiceAbort=null;voiceBusy=false}}
}
async function recordLocal(){
 if(voiceRecorder?.state==='recording'){voiceRecorder.stop();return}
 if(voiceBusy)return;
 const a=activeUnit();if(!a)return;endDictation();const ticket=voiceTicket,route=page(),index=a.turn,original=a.s.drafts[index];
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){voiceStatus('idle','当前浏览器不支持录音，请用新版 Chrome 或 Edge 从“启动言宜”打开。 Use Chrome or Edge with the local launcher.');return}
 voiceBusy=true;voiceStatus('requesting','正在准备麦克风，请允许录音权限…… Preparing microphone; allow access…');
 try{
  if(!await checkLocalSpeech())throw Error('本地识别服务未就绪，请重新打开“启动言宜”。 Local recognition is not ready; reopen the launcher.');
  if(ticket!==voiceTicket)return;
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}});
  if(ticket!==voiceTicket){stream.getTracks().forEach(t=>t.stop());return}
  voiceStream=stream;const recorder=new MediaRecorder(stream),chunks=[];voiceRecorder=recorder;
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  recorder.onerror=()=>{if(ticket===voiceTicket){endDictation();voiceStatus('idle','录音失败，请重新开始。 Recording failed; try again.')}};
  recorder.onstop=()=>{clearTimeout(voiceTimer);stream.getTracks().forEach(t=>t.stop());if(ticket!==voiceTicket)return;voiceRecorder=null;voiceStream=null;transcribeAudio(new Blob(chunks,{type:recorder.mimeType}),ticket,route,index,original)};
  recorder.start();voiceTimer=setTimeout(()=>{if(recorder.state==='recording')recorder.stop()},30000);
  voiceStatus('recording','正在录音……说完请点“结束录音”。 Recording… tap Stop when finished.');
 }catch(e){if(ticket===voiceTicket){endDictation();voiceStatus('idle',voiceError(e))}}
}
function startDictation(){
 if(dictation){dictation.stop();return}
 const Constructor=window.SpeechRecognition||window.webkitSpeechRecognition,a=activeUnit();
 if(!Constructor||!a)return;endDictation();const ticket=voiceTicket,route=page(),index=a.turn,original=a.s.drafts[index],engine=new Constructor();let received=false,hadError=false;
 dictation=engine;speechRoute=route;voiceBusy=true;engine.lang='zh-CN';engine.continuous=false;engine.interimResults=true;
 engine.onresult=e=>{if(ticket!==voiceTicket||page()!==route||activeUnit()?.turn!==index)return;const words=Array.from(e.results).map(x=>x[0].transcript).join('');a.s.drafts[index]=(original+words).slice(0,300);received=!!words;savePractice(a.u.id);const field=document.getElementById('unit-input');if(field)field.value=a.s.drafts[index]};
 engine.onerror=e=>{if(ticket!==voiceTicket)return;hadError=true;voiceMessage=({'not-allowed':'麦克风权限被拒绝，请允许后重试。 Microphone permission denied.','no-speech':'没有听到清楚的语音，请再试一次。 No clear speech detected.','network':'浏览器在线听写连接失败。请用“启动言宜”的本地识别，或输入法麦克风。 Online dictation failed; use the local launcher.','audio-capture':'未找到可用的麦克风。 No microphone available.'})[e.error]||'浏览器听写不可用，请使用本地识别或输入法听写。 Use local or keyboard dictation.';};
 engine.onend=()=>{if(ticket!==voiceTicket)return;clearTimeout(voiceTimer);dictation=null;voiceBusy=false;voiceStatus('idle',hadError?voiceMessage:received?'识别完成，请核对文字后发送。 Check the transcript before sending.':'未识别到文字，请重试。 No words recognised; try again.')};
 try{engine.start();voiceTimer=setTimeout(()=>{if(dictation===engine)engine.stop()},30000);voiceStatus('recording','正在听写，请说中文…… Listening for Mandarin…')}catch(e){endDictation();voiceStatus('idle',voiceError(e))}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-voice]');if(!b)return;if(b.dataset.voice==='record')recordLocal();else if(b.dataset.voice==='browser')startDictation();else{endDictation();voiceStatus('idle','已取消，可重新录音。 Cancelled; you can start again.')}});
document.addEventListener('change',async e=>{if(e.target.id!=='transcribe-file'||!e.target.files[0])return;const a=activeUnit();if(!a)return;const file=e.target.files[0];endDictation();await transcribeAudio(file,voiceTicket,page(),a.turn,a.s.drafts[a.turn]);});
window.addEventListener('hashchange',()=>{endDictation();voiceMessage=''});
window.addEventListener('pagehide',()=>endDictation());
