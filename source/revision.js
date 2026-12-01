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
const WORDING_ERRORS=[
 [/我不有(空|时间)/,'“有”的否定用“没有”。把这处改成“我没空”或“我没有时间”。','Negate 有 with 没有: say 我没空 or 我没有时间.'],
 [/谢谢[你您]帮忙我/,'“帮忙”后面不直接接“我”。改成“谢谢你帮我”或“谢谢你帮忙”。','Use 谢谢你帮我 or 谢谢你帮忙; do not put 我 directly after 帮忙.'],
 [/见在哪[里儿]|见在什么地方/,'地点放在“见”前面，改成“在哪里见”。','Put the location before 见: 在哪里见？.'],
 [/我去不了吗/,'“去不了吗”是在问能否去。如果你要说明不能去，去掉“吗”，说“我去不了”。','去不了吗 asks a question. To state that you cannot go, remove 吗.']
];
function analyzeReply(id,raw,index){
 const t=PRACTICE[id].turns[index],normalized=raw.replace(/\s+/gu,'');
 const result=t.requirements.map(r=>{
  let match=new RegExp(r.pattern,'u').exec(normalized);
  // Do not count a keyword inside a locally negated phrase as completed.
  if(match){const before=normalized.slice(Math.max(0,match.index-5),match.index);if(/(?:不想|不愿|不需要|不用|不要|没有|并不|不|没)$/.test(before)&&!/^(没|不)/.test(match[0]))match=null;}
  return {...r,evidence:match?.[0]||''};
 });
 const issues=[];
 if(id==='I01'&&index===0&&/没空|没时间|去不了|不能去|不行|不可以/.test(normalized))issues.push(['你说了不能去，与本轮“三点有空、想接受邀请”的设定不同。拒绝本身可以，但这次请练习接受并问地点。','You declined, while this exercise asks you to accept and ask for the café. Declining is valid in life, but changes this task.']);
 if(id==='I01'&&index===1&&/哪[里儿]|哪家/.test(normalized))issues.push(['朋友已说“学校门口的咖啡店”。再次问地点会重复已知信息；这轮可以确认能否按安排见面。','The café is already specified. Asking where again repeats known information; confirm the arrangement.']);
 if(id==='I03'&&/明天见|明早见|明天.{0,5}书店见/.test(normalized))issues.push(['“明天告诉你”只承诺明天回复，没有约好明天去书店。把“明天见”改成“明天再联系”。','Tomorrow is the reply time, not a confirmed visit. Replace 明天见 with 明天再联系.']);
 if(id==='I02'&&index===0&&/(周四|星期四).{0,3}(可以|有空|没问题)/.test(normalized))issues.push(['题目设定周四没空。这里说周四可以，会让朋友误以为原计划不用改。','The scenario says Thursday is unavailable; accepting it changes the intended plan.']);
 if(id==='A03'&&index===1&&/明天|后天|下周/.test(normalized))issues.push(['你说的时间晚于“今天要复习”。这轮请商量今天拿到笔记或照片的时间。','Your proposed time is later than today’s revision goal. Arrange to get the notes or photos today.']);
 if(/^C/.test(id)&&index===0&&/不客气|不用谢/.test(normalized))issues.push(['“不客气／不用谢”通常回应道谢。这里对方在称赞你，可以换成“谢谢”接住称赞。','不客气 and 不用谢 usually answer thanks. Here 谢谢 acknowledges a compliment.']);
 if(id==='H03'&&index===0&&/必须|赶紧|马上帮|现在就/.test(normalized))issues.push(['对方已经说现在帮不了。要求马上帮忙没有接受这个限制；可以先回应“没关系”，再问别的时间。','They cannot help now. Demanding immediate help ignores that boundary; acknowledge it and ask about another time.']);
 const chinese=/[\u3400-\u9fff]/.test(raw),errors=WORDING_ERRORS.filter(([re])=>re.test(raw));
 return {requirements:result,issues,errors,chinese,ready:chinese&&result.every(r=>r.evidence)&&!issues.length&&!errors.length};
}
function coach(u,raw,index){
 const t=PRACTICE[u.id].turns[index],a=analyzeReply(u.id,raw,index),q=x=>'<q>'+esc(x)+'</q>';
 const dim=(cn,en,body)=>'<section class="dimension"><h3>'+bi(cn,en)+'</h3>'+body+'</section>';
 let wording=!a.chinese?'<p>'+bi('这段回答还没有中文文字，暂时无法逐句分析。可以用中文输入或语音转文字，再提交。','There is no Chinese text to analyse yet. Type or dictate a Chinese reply and submit it.')+'</p>':a.errors.length?a.errors.map(([re,cn,en])=>'<p>'+q(raw.match(re)[0])+' '+bi(cn,en)+'</p>').join(''):'<p>'+q(raw)+' '+bi('没有发现已覆盖的常见句式错误。下面继续检查这句话有没有完成本轮任务。','No covered common wording error was found. Next, check whether this reply fulfils the current task.')+'</p>';
 let style='';
 const courteous=raw.match(/不好意思|劳驾|谢谢|多谢|请|能不能|可不可以|可以.{0,12}吗|能.{0,12}吗|怎么样|没关系/);
 if(courteous)style='<p>'+q(courteous[0])+' '+bi(/谢/.test(courteous[0])?'这处表达了感谢；如果本轮还有具体问题，感谢之后还要回应那个问题。':/没关系/.test(courteous[0])?'这处接住了对方的歉意或困难，后面可以接你的实际安排。':'这处让请求或提议更容易商量，可以保留。',/谢/.test(courteous[0])?'This expresses thanks. If a specific question remains, answer it too.':/没关系/.test(courteous[0])?'This acknowledges the difficulty or apology; follow it with any practical arrangement.':'This makes your request or suggestion easier to discuss; keep it.')+'</p>';
 else if(/必须|快点|赶紧|给我.{0,6}[！!]/.test(raw))style='<p>'+q(raw.match(/必须|快点|赶紧|给我.{0,6}[！!]/)[0])+' '+bi('这处语气比较强。向同学或老师求助时，可以改用“可以……吗”，给对方商量的空间。','This sounds forceful. For a request to a classmate or teacher, 可以……吗 leaves room to discuss it.')+'</p>';
 else if(a.ready)style='<p>'+q(raw)+' '+bi('这个简短回应能接上当前问题，不需要为了显得礼貌而强行加长。','This brief response fits the current turn; there is no need to make it longer just to sound polite.')+'</p>';
 else style='<p>'+q(raw)+' '+bi('先保留你想表达的意思，再按下面缺少的信息补一句。建议开头：'+t.starter,'Keep your intended meaning and add the missing information below. Suggested start: '+t.starter)+'</p>';
 const context='<p class="turn-question">'+bi('这一轮对方说：','In this turn, your partner said:')+text3(t.prompt)+'</p>'+a.issues.map(([cn,en])=>'<p class="specific-issue">'+bi(cn,en)+'</p>').join('')+'<ul class="feedback-checks">'+a.requirements.map(r=>'<li class="'+(r.evidence?'met':'missing')+'"><b>'+bi((r.evidence?'✓ 已表达：':'○ 再补充：')+r.label,(r.evidence?'Found: ':'Add or clarify: ')+r.en)+'</b>'+(r.evidence?'<p>'+bi('原句依据：','Evidence from your reply:')+q(r.evidence)+'</p>':'<p>'+bi('在“'+raw+'”里，暂未明确识别到这部分。'+r.why,'This part is not clear in your reply. '+r.whyEn)+'</p><p>'+bi('可以补上：'+r.example,'You could add: '+r.example)+'</p>')+'</li>').join('')+'</ul>';
 return '<div class="feedback-v06" role="status"><p class="small">'+bi('针对你这一次回答','Feedback on this reply')+'</p><blockquote class="own-reply">'+esc(raw)+'</blockquote>'+dim('词句与准确度','Wording and clarity',wording)+dim('表达自然度','Conversational phrasing',style)+dim('情境适切度','Fit with this exchange',context)+'<div class="focus-card"><strong>'+bi(a.ready?'另一种参考说法':'可以这样把信息说完整',a.ready?'Another possible reply':'One way to make the reply complete')+'</strong>'+voiced(t.reference)+'</div></div>';
}
function responsePage(u,s,index){
 const p=PRACTICE[u.id],t=p.turns[index],answer=s.sent[index];
 if(index&& !s.sent[0])return unitHeader(u,4)+panel(bi('先完成第一轮回答，再接着聊。','Reply to the opening message first.'))+buttonLink(unitUrl(u.id,'reply'),bi('开始对话','Start the conversation'));
 const chat=p.turns.slice(0,index+1).map((x,i)=>{
  let out='';
  if(i>0&&!analyzeReply(u.id,s.sent[i-1],i-1).ready)out='<div class="dialogue-bridge">'+bi('下一轮按参考情境继续练习：'+p.turns[i-1].reference[0],'For the next turn, assume this example reply: '+p.turns[i-1].reference[2])+'</div>';
  return out+'<div class="bubble"><span class="speaker">'+bi(u.id==='H02'?'老师':'对方',u.id==='H02'?'Teacher':'Partner')+'</span>'+voiced(x.prompt)+'</div>'+(s.sent[i]?'<div class="bubble mine"><span class="speaker">'+bi('你','You')+'</span>'+esc(s.sent[i])+'</div>':'');
 }).join('');
 const guide='<section class="dialogue-guide"><div class="section-line"><strong>'+bi('这一轮怎么回答','Your task this turn')+'</strong><span>'+(index+1)+' / 3</span></div><p>'+bi(t.guide,t.en)+'</p><p class="starter">'+bi('试着开头：'+t.starter,'Try starting with: '+t.starter)+'</p><details><summary>'+bi('需要帮助？听一句示例','Need help? Hear an example')+'</summary>'+voiced(t.reference)+'</details></section>';
 return unitHeader(u,index?4:3)+'<p class="scene-intro">'+bi(...p.scene)+'</p><section class="dialogue" aria-label="对话记录">'+chat+'</section>'+guide+
 (answer?coach(u,answer,index)+'<button class="secondary" data-edit>'+bi('修改这句，再看反馈','Revise this reply')+'</button>'+(index===2?'<button class="primary" data-done>'+bi('完成这一课 🎉','Finish this lesson 🎉')+'</button>':index===0?buttonLink(unitUrl(u.id,'follow'),bi('接着聊 →','Keep chatting →')):'<button class="primary" data-practice="next">'+bi('再接一句 →','One more turn →')+'</button>'):
 '<div class="answer-modes"><button type="button" class="option '+(!s.voice?'selected':'')+'" data-medium="text">'+micro('文字回答','Wénzì huídá','Type')+'</button><button type="button" class="option '+(s.voice?'selected':'')+'" data-medium="voice">'+micro('语音输入','Yǔyīn shūrù','Voice')+'</button></div>'+(s.voice?speechBox():'')+'<form id="unit-reply"><label for="unit-input">'+bi(s.voice?'识别后的文字（可以修改）':'你的回答',s.voice?'Transcript (you can edit it)':'Your reply')+'</label><textarea id="unit-input" '+(voiceBusy?'disabled':'')+' required maxlength="300" placeholder="'+esc(t.starter)+'">'+esc(s.drafts[index])+'</textarea><button class="primary" type="submit" '+(voiceBusy?'disabled':'')+'>'+bi('发送并查看解析','Send and see feedback')+'</button></form>');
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
