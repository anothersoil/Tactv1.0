const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1],nodes=new Map(),prefs=new Map(),events={},classes=new Map();
const el=k=>{if(!nodes.has(k))nodes.set(k,{value:'',innerHTML:'',textContent:'',setAttribute(){}});return nodes.get(k)};
const ctx={document:{querySelector:el,querySelectorAll:()=>[],getElementById:k=>el('#'+k),body:{classList:{toggle:(k,v)=>classes.set(k,v)}},addEventListener(t,f){(events[t]??=[]).push(f)}},location:{hash:'#home',protocol:'file:',hostname:''},window:{localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v),removeItem:k=>prefs.delete(k)},addEventListener(){},scrollTo(){}},Audio:class{play(){return Promise.resolve()}pause(){}},setTimeout,clearTimeout,console};
vm.createContext(ctx);const run=s=>vm.runInContext(s,ctx);run(script);
const view=route=>{ctx.location.hash='#'+route;run('render()');return el('#app').innerHTML};
assert(!view('welcome').includes('Show pinyin'));assert(!view('settings').includes('Show pinyin'));
const ids=run('Object.keys(PRACTICE)');assert.equal(ids.length,15);
const failures=[];let submitted=0;
for(const id of ids){
 const data=run('PRACTICE.'+id),s=run('lessonState('+JSON.stringify(id)+')');
 const study=view('u/'+id+'/learn');assert(!study.includes('换个情境听'));assert(!study.includes(' '+id+'</span>'));assert(study.includes('关联词语'));
 s.checked=true;s.choice='other';const wrong=view('u/'+id+'/check');assert(wrong.includes('你选择的是')&&wrong.includes('为什么不对应'));assert(wrong.includes(run('MEAN.'+id+'.wrong[0]')));s.choice='best';assert(view('u/'+id+'/check').includes('你听懂了'));
 for(let turn=0;turn<3;turn++){
  s.chatIndex=turn||1;assert(!view('u/'+id+'/'+(turn?'follow':'reply')).includes('class="reference-reply"'));
  const raw=data.turns[turn].reference[0],analysis=run('analyzeReply('+JSON.stringify(id)+','+JSON.stringify(raw)+','+turn+')');
  if(!analysis.ready)failures.push({id,turn,raw,missing:analysis.requirements.filter(x=>!x.evidence).map(x=>x.label),issues:analysis.issues});
  el('#unit-input').value=raw;
  for(const f of events.submit)f({target:{id:'unit-reply'},preventDefault(){}});
  const output=el('#app').innerHTML;assert.equal((output.match(/class="pragmatic-feedback"/g)||[]).length,1);assert(output.includes(raw));assert.equal((output.match(/class="reference-reply"/g)||[]).length,1);assert(!output.includes('这一轮怎么回答'));assert(!output.includes('试着开头'));assert.equal(s.sent[turn],raw);submitted++;
 }
 run('completeLesson(activeUnit())');assert(prefs.get('tact-unit-'+id)==='done');assert(view('u/'+id+'/done').includes('恭喜你'));assert(view('history').includes(run('CATALOG.'+id+'.title[0]')));
}
assert.deepEqual(failures,[],'Every authored reference must satisfy its own task');
let a=run("analyzeReply('I01','好呀',0)");assert(a.requirements[0].evidence);assert(!a.requirements[1].evidence);assert(!a.ready);
assert(run("coach(CATALOG.I01,'好呀',0)").includes('咖啡店'));
assert(!run("analyzeReply('I01','我不想去，在哪里见？',0)").ready);
assert(run("analyzeReply('I03','好，明天书店见！',1)").issues.length);
assert(!run("analyzeReply('H01','我不想借伞',0)").requirements[0].evidence);
assert(run("analyzeReply('A03','明天下午',1)").issues.length);
assert(!run("analyzeReply('A02','不好意思',0)").ready);
assert.equal(run("analyzeReply('H02','今天太阳真好',0).status"),'uncertain');
assert(!run("coach(CATALOG.C01,'<img src=x onerror=alert(1)>',0)").includes('<img'));
assert(run("coach(CATALOG.C01,'中文<img>',0)").includes('&lt;img&gt;'));
assert(run("analyzeReply('C02','谢谢',0)").requirements[0].evidence);
assert(run("analyzeReply('C02','谢谢',0)").ready);
for(const topic of 'IGHCA')assert.equal((view('topic/'+topic).match(/class="route topic-link"/g)||[]).length,3);
for(const route of ['lesson','quiz','write','prep','chat','feedback','entry','auth','welcome','home','settings','history'])assert(view(route).length>100);
run("action('language');action('toggle')");assert(classes.get('no-english')&&classes.get('no-pinyin'));
console.log('PASS: 15 lessons; 30 quiz branches; '+submitted+' contextual reply turns; 15 completion/history paths; missing details, conflicts, uncertainty, negation and HTML escaping.');
