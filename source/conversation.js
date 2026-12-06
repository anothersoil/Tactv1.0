// The current exchange stays visible; earlier turns are available on demand.
function responsePage(u,s,index){
 const p=PRACTICE[u.id],t=p.turns[index],answer=s.sent[index];
 if(index&&!s.sent[index-1])return unitHeader(u,4)+'<p>'+bi('先完成第一轮，再接着聊。','Start with the opening reply.')+'</p>'+buttonLink(unitUrl(u.id,'reply'),bi('开始对话','Start the conversation'));
 const bubble=(row,mine=false)=>'<div class="bubble '+(mine?'mine':'partner')+'"><span class="speaker">'+bi(mine?'你':u.id==='H02'?'老师':'对方',mine?'You':u.id==='H02'?'Teacher':'Partner')+'</span>'+(mine?esc(row):voiced(row))+'</div>';
 const history=index?'<details class="conversation-history"><summary>'+bi('前面的对话 · '+index+' 轮','Earlier messages · '+index+' turn'+(index>1?'s':''))+'</summary><div class="history-messages">'+p.turns.slice(0,index).map((x,i)=>bubble(x.prompt)+bubble(s.sent[i],true)).join('')+'</div></details>':'';
 const next=index===2?'<button class="primary" data-done>'+bi('完成这一课 🎉','Finish this lesson 🎉')+'</button>':index===0?buttonLink(unitUrl(u.id,'follow'),bi('接着聊 →','Keep chatting →')):'<button class="primary" data-practice="next">'+bi('接着聊 →','Keep chatting →')+'</button>';
 const composer='<div class="answer-modes"><button type="button" class="option '+(!s.voice?'selected':'')+'" data-medium="text">'+bi('文字','Type')+'</button><button type="button" class="option '+(s.voice?'selected':'')+'" data-medium="voice">'+bi('🎙 语音','Voice')+'</button></div>'+(s.voice?speechBox():'')+'<form id="unit-reply"><label for="unit-input">'+bi(s.voice?'核对文字，再发送':'你的回答',s.voice?'Check the transcript, then send':'Your reply')+'</label><textarea id="unit-input" '+(voiceBusy?'disabled':'')+' required maxlength="300" placeholder="'+esc('写一句回复… / Your reply…')+'">'+esc(s.drafts[index])+'</textarea><button class="primary" type="submit" '+(voiceBusy?'disabled':'')+'>'+bi('发送','Send')+'</button></form>';
 return '<div class="conversation-page">'+unitHeader(u,index?4:3)+(index?'':'<p class="scene-intro">'+bi(...p.scene)+'</p>')+history+'<div class="turn-count">'+bi('对话 '+(index+1)+' / 3','Turn '+(index+1)+' / 3')+'</div><section class="dialogue dialogue-current" aria-label="当前对话">'+bubble(t.prompt)+(answer?bubble(answer,true):'')+'</section>'+(answer?'<div class="reply-result">'+coach(u,answer,index)+'<div class="reply-actions"><button class="textbtn" data-edit>'+bi('改一下','Edit reply')+'</button>'+next+'</div></div>':composer)+'</div>';
}
// Re-renders from recording/status changes must not replay the chat animation.
const chatShown=new Set();let chatRevealTimer=null,chatPending=null;
const renderBeforeChat=render;
function animateCurrentChat(){
 if(chatRevealTimer){clearTimeout(chatRevealTimer);chatRevealTimer=null;}
 const a=activeUnit();if(!a||!['reply','follow'].includes(a.step)){chatPending=null;return;}
 const root=document.querySelector('.conversation-page');if(!root||!root.querySelector)return;
 const answer=a.s.sent[a.turn],base=a.u.id+':'+a.turn,key=base+':'+answer;
 const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 const result=root.querySelector('.reply-result'),incoming=root.querySelector('.partner'),outgoing=root.querySelector('.mine');
 if(!answer){
  // Editing an answer makes the next submission a new exchange, even if unchanged.
  for(const k of chatShown)if(k.startsWith(base+':'))chatShown.delete(k);
  if(!chatShown.has(base)&&!reduced)incoming?.classList.add('chat-arrive');
  chatShown.add(base);chatPending=null;return;
 }
 if(chatShown.has(key)||reduced){chatShown.add(key);chatPending=null;return;}
 outgoing?.classList.add('chat-arrive');
 result.hidden=true;
 if(!chatPending||chatPending.key!==key)chatPending={key,at:Date.now()+520};
 chatRevealTimer=setTimeout(()=>{
  chatRevealTimer=null;
  if(!result.isConnected)return;
  result.hidden=false;result.classList.add('feedback-arrive');
  const feedback=result.querySelector('.pragmatic-feedback');feedback?.setAttribute('role','status');
  chatShown.add(key);chatPending=null;
 },Math.max(0,chatPending.at-Date.now()));
}
render=function(){renderBeforeChat();animateCurrentChat();};
