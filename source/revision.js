const bi=(cn,en)=>'<span>'+esc(cn)+'</span>'+(en?'<span class="en">'+esc(en)+'</span>':'');
function page(){const p=location.hash.slice(1)||'entry';return ({lesson:'u/I01/learn',quiz:'u/I01/check',write:'u/I01/reply',prep:'u/I01/follow',chat:'u/I01/follow',feedback:'u/I01/follow'})[p]||p;}
function lessonState(id){
 if(!sessions.has(id)){
  let saved;try{saved=JSON.parse(prefStore.getItem('tact-v06-draft-'+id)||'null')}catch{}
  const s={choice:null,checked:false,drafts:['','',''],sent:['','',''],versions:[[],[],[]],voice:false,chatIndex:1};
  if(saved&&Array.isArray(saved.sent)&&Array.isArray(saved.drafts)){for(let i=0;i<3;i++){s.sent[i]=String(saved.sent[i]||'').slice(0,300);s.drafts[i]=String(saved.drafts[i]||'').slice(0,300)}s.chatIndex=saved.chatIndex===2?2:1;}
  sessions.set(id,s);
 }
 return sessions.get(id);
}
function savePractice(id){const s=lessonState(id);prefStore.setItem('tact-v06-draft-'+id,JSON.stringify({drafts:s.drafts,sent:s.sent,chatIndex:s.chatIndex}));}
function activeUnit(){const [prefix,id,step]=page().split('/');if(prefix!=='u'||!CATALOG[id])return null;const s=lessonState(id);return {u:CATALOG[id],s,step,turn:step==='follow'?s.chatIndex:0};}
function isDone(id){return prefStore.getItem('tact-unit-'+id)==='done'||(id==='I01'&&complete);}
function lessonName(id){return '第'+Number(id.slice(1))+'课';}
function unitHeader(u,step){const topic=topicFor(u.id);return back('topic/'+topic[0])+'<div class="section-line"><span class="lesson-id">'+topic[1]+' '+topic[2]+' · '+lessonName(u.id)+'</span><small>'+step+' / 4</small></div><h2>'+text3(u.title)+'</h2>'+prog(step);}
function newStudy(u){
 const m=MEAN[u.id],words=distinct([...m.words,...(u.id==='I01'?WORDS.slice(0,17):u.words)]),examples=distinct([...m.extra,...(u.id==='I01'?WORDS.slice(17,27):[u.example,u.response])]);
 return unitHeader(u,1)+'<section class="signal"><p class="scene-intro">'+text3(m.scene)+'</p>'+voiced(m.anchor)+'</section>'+fold(['这句话是什么意思？','Zhè jù huà shì shénme yìsi?','What does this mean?'],'<p>'+text3(m.intent)+'</p>')+fold(['关联词语 · '+words.length,'Guānlián cíyǔ','Related words'],words.map(voiced).join(''))+fold(['更多说法 · '+examples.length,'Gèng duō shuōfǎ','More examples'],examples.map(voiced).join(''))+buttonLink(unitUrl(u.id,'check'),micro('听懂了吗？试一题','Tīngdǒng le ma? Shì yì tí','Check your understanding'));
}
function newQuiz(u,s){
 const m=MEAN[u.id];
 const options=quizOrder(u.id).map((key,i)=>'<button type="button" class="option meaning-choice '+(s.choice===key?'selected':'')+'" data-answer="'+key+'" aria-pressed="'+(s.choice===key)+'"><small>'+('AB'[i])+'</small>'+text3(key==='best'?m.right:m.wrong)+'</button>').join('');
 let feedback='';
 if(s.checked){
  const correct=s.choice==='best';
  feedback='<section class="focus-card '+(correct?'':'retry-card')+'" role="status"><h3>'+bi(correct?'✓ 你听懂了！':'再看看这句的意思',correct?'You got it!':'Let us look at the meaning')+'</h3>'+(correct?'<p>'+text3(m.evidence)+'</p>':'<p><b>'+bi('你选择的是','You chose')+'</b>'+text3(m.wrong)+'</p><p><b>'+bi('为什么不对应','Why it does not fit')+'</b>'+bi(...WRONG_REASONS[u.id])+'</p><p><b>'+bi('这句话实际在表达','What the speaker means')+'</b>'+text3(m.right)+'</p><p class="small">'+bi('请重新选一次。','Choose again to continue.')+'</p>')+'</section>'+(correct?buttonLink(unitUrl(u.id,'reply'),micro('试着接话','Shìzhe jiēhuà','Try replying')):'');
 }else feedback='<button class="primary" data-showanswer '+(s.choice?'':'disabled')+'>'+micro('查看解析','Chákàn jiěxī','Check my answer')+'</button>';
 return unitHeader(u,2)+'<p>'+micro('对方想表达什么？','Duìfāng xiǎng biǎodá shénme?','What does the speaker mean?')+'</p>'+panel(voiced([m.test[0],m.test[1],promptEnglish[u.id]]))+options+feedback;
}
function completeLesson(a){if(!a.s.sent.every(Boolean)||a.s.sent.length<3)return;endDictation();prefStore.setItem('tact-unit-'+a.u.id,'done');if(a.u.id==='I01'){complete=true;prefStore.setItem('yy-complete','yes')}go(unitUrl(a.u.id,'done'));playCelebration();}
function completionPage(u){
 if(!isDone(u.id))return unitHeader(u,4)+panel(bi('完成三轮对话后，就能点亮这一课。','Complete the three turns to finish this lesson.'))+buttonLink(unitUrl(u.id,'reply'),bi('继续练习','Continue practice'));
 const topic=topicFor(u.id),n=Number(u.id.slice(1)),next=n<3?unitUrl(u.id[0]+'0'+(n+1),'learn'):'home';
 return '<section class="celebration"><div class="confetti" aria-hidden="true">✨ 🎊 ✨</div><div class="celebration-face" aria-hidden="true">🥳</div><h2>'+micro('恭喜你，完成这一课！','Gōngxǐ nǐ, wánchéng zhè yí kè!','You did it! Lesson complete!')+'</h2><p>'+bi(topic[2]+' · '+lessonName(u.id),topic[4]+' · Lesson '+n)+'</p><p>'+bi('你完成了听懂话意和三轮对话练习。继续一点点进步！','You practised understanding meaning and three conversation turns. Keep taking small steps!')+'</p><div class="lesson-stars" aria-label="本主题完成情况">'+[1,2,3].map(i=>'<span>'+ (isDone(u.id[0]+'0'+i)?'🌟':'☆')+'<small>第'+i+'课</small></span>').join('')+'</div><button class="secondary" data-practice="cheer">'+bi('🔊 再听一次祝贺','🔊 Hear the celebration again')+'</button><p id="cheer-note" class="small" role="status"></p>'+buttonLink(next,bi(n<3?'继续下一课 →':'去看看其他主题 →',n<3?'Continue to the next lesson →':'Explore other topics →'))+buttonLink('topic/'+u.id[0],bi('回到本主题','Back to this topic'),'secondary')+'</section>';
}
function playCelebration(){if(currentAudio)currentAudio.pause();const a=new Audio(CELEBRATION_AUDIO);currentAudio=a;a.play().catch(()=>{const note=document.getElementById('cheer-note');if(note)note.textContent='点击“再听一次祝贺”播放声音。 Tap to play the celebration.'});}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-practice]');if(!b)return;
 const a=activeUnit();if(b.dataset.practice==='cheer'){playCelebration();return}
 if(b.dataset.practice==='next'&&a&&a.s.sent[1]){endDictation();a.s.chatIndex=2;savePractice(a.u.id);render();window.scrollTo(0,0)}
});
document.addEventListener('click',e=>{const b=e.target.closest('[data-action="reset"]');if(!b)return;endDictation();for(const id of Object.keys(PRACTICE)){prefStore.removeItem('tact-unit-'+id);prefStore.removeItem('tact-v06-draft-'+id)}sessions.clear();},true);
// Speaking newly authored prompts uses locally generated audio, not a network TTS service.
const originalVoiced=voiced;
voiced=function(row){const clip=ADDED_AUDIO[row[0]];return clip?'<div class="spoken"><div>'+text3(row)+'</div><button type="button" class="sound" data-added="'+esc(row[0])+'" aria-label="播放：'+esc(row[0])+'">▶</button></div>':originalVoiced(row);};
document.addEventListener('click',e=>{const b=e.target.closest('[data-added]');if(!b)return;if(currentAudio)currentAudio.pause();const a=new Audio(ADDED_AUDIO[b.dataset.added]);currentAudio=a;b.textContent='♪';a.onended=a.onpause=()=>b.textContent='▶';a.play().catch(()=>b.textContent='↻');});
