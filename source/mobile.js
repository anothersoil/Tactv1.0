function mobileInstallLink(){
 if(typeof navigator==='undefined'||location.protocol==='file:'||/TactAndroid\//.test(navigator.userAgent))return '';
 const url='/install.html'+(classCode?'#join='+encodeURIComponent(classCode):'');
 return '<a class="secondary route install-link" href="'+esc(url)+'">'+bi('安装到手机','Install on your phone')+'</a>';
}
const entryBeforeMobile=emailEntryPage;
emailEntryPage=function(){return entryBeforeMobile()+mobileInstallLink()};
const accountBeforeMobile=emailAccountMarkup;
emailAccountMarkup=function(){return accountBeforeMobile()+mobileInstallLink()};
if(typeof navigator!=='undefined'&&'serviceWorker' in navigator&&['https:','http:'].includes(location.protocol))navigator.serviceWorker.register('/service-worker.js').catch(()=>{});
// iOS pauses pages without navigation when switching apps or locking the phone.
document.addEventListener('visibilitychange',()=>{if(document.hidden&&voiceBusy){endDictation();voiceMessage='录音已暂停，请重新开始。 Recording stopped. Please start again.';render()}});
