const fs=require('fs'),path=require('path'),vm=require('vm');process.chdir(__dirname);
const read=f=>fs.readFileSync(f,'utf8');
const crypto=require('node:crypto'),assetDir=path.resolve('../assets/audio');fs.mkdirSync(assetDir,{recursive:true});
function asset(data){const bytes=Buffer.isBuffer(data)?data:Buffer.from(data.split(',')[1],'base64'),name=crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16)+'.wav';fs.writeFileSync(path.join(assetDir,name),bytes);return 'assets/audio/'+name}
function externalize(value){if(typeof value==='string'&&value.startsWith('data:audio/'))return asset(value);if(Array.isArray(value))return value.map(externalize);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,externalize(v)]));return value}
let core=read('core.js');
function replace(a,b){if(!core.includes(a))throw Error('Missing fragment: '+a);core=core.replace(a,()=>b)}
core=core.replace(/^render\(\);\s*$/gm,'');
replace("if(currentAudio)currentAudio.pause();if(page()!=='write')stopRecorder()","if(currentAudio&&!page().endsWith('/done'))currentAudio.pause();if(page()!=='write')stopRecorder()");
replace("html=u.id==='I01'&&step==='reply'?showFilm():u.id==='I01'&&step==='follow'?showCafe():step==='check'?newQuiz(u,s)","html=step==='done'?completionPage(u):step==='check'?newQuiz(u,s)");
replace("else if(button.hasAttribute('data-done')){prefStore.setItem('tact-unit-'+u.id,'done');go('topic/'+u.id[0]);return}","else if(button.hasAttribute('data-done')){completeLesson(a);return}");
replace("else if(button.hasAttribute('data-edit')){s.sent[turn]='';s.voice=false}","else if(button.hasAttribute('data-edit')){endDictation();s.sent[turn]='';for(let i=turn+1;i<3;i++){s.sent[i]='';s.drafts[i]='';s.versions[i]=[]}if(turn===0)s.chatIndex=1;s.voice=false;savePractice(u.id)}");
replace("a.s.versions[a.turn].push(value);render();", "a.s.versions[a.turn].push(value);savePractice(a.u.id);render();");
replace("const value=$('#unit-input').value.trim();if(!value)return;", "if(voiceBusy)return;const value=$('#unit-input').value.trim();if(!value)return;");
replace("if(a&&e.target.id==='unit-input')a.s.drafts[a.turn]=e.target.value", "if(a&&e.target.id==='unit-input'){a.s.drafts[a.turn]=e.target.value;savePractice(a.u.id)}");
replace("<span class=\"lesson-id\">'+lastUnit+'</span>","<span class=\"lesson-id\">'+topicFor(lastUnit)[2]+' · '+lessonName(lastUnit)+'</span>");
replace("<span class=\"lesson-id\">'+id+'</span>","<span class=\"lesson-id\">'+lessonName(id)+'</span>");
core=core.replace(/<div class="setting"><span>\$\{t\('Show pinyin','显示拼音','xiǎnshì pīnyīn'\)\}<\/span><button class="switch" data-action="toggle">\$\{py\?'ON':'OFF'\}<\/button><\/div>/g,'');
// Remove obsolete browser speech implementation; V0.7 handles cancellation and transcription.
core=core.replace(/let dictation=null;[\s\S]*?(?=function talkControls\()/,"let dictation=null;let speechHint='';let speechRoute='';let talkMode='text';\n");
const audio=externalize(JSON.parse(read('audio-data.json')));
for(const [name,clips] of Object.entries(audio))core=core.replace('__'+name+'__',()=>JSON.stringify(clips));
const rows=JSON.parse(read('new-phrases.json'));
function wav(i){
 const b=fs.readFileSync('audio/'+i+'.wav'),offset=b.indexOf('data',32),n=b.readUInt32LE(offset+4)/2,rate=b.readUInt32LE(24),count=Math.floor(n*12000/rate),out=Buffer.alloc(44+count+(count%2));
 if(b.readUInt16LE(22)!==1||b.readUInt16LE(34)!==16)throw Error('Unexpected voice format');
 out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8);out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);out.writeUInt32LE(12000,24);out.writeUInt32LE(12000,28);out.writeUInt16LE(1,32);out.writeUInt16LE(8,34);out.write('data',36);out.writeUInt32LE(count,40);
 for(let j=0;j<count;j++){const p=j*rate/12000,a=Math.floor(p),v=b.readInt16LE(offset+8+a*2),w=b.readInt16LE(offset+8+Math.min(n-1,a+1)*2);out[44+j]=(Math.round(v+(w-v)*(p-a))>>8)+128}
 return asset(out);
}
const known=new Set([...Object.keys(JSON.parse(core.match(/const PRON=(.*);/)[1])),...Object.keys(JSON.parse(core.match(/const AUDIO_INDEX=(.*);/)[1])),...JSON.parse(core.match(/const WORDS=(.*);/)[1]).map(x=>x[0])]);
const added=Object.fromEntries(rows.map((row,i)=>[row[0],i]).filter(([text])=>!known.has(text)).map(([text,i])=>[text,wav(i)]));
const cheer=added['恭喜你，完成这一课！你又进步了一点点。继续加油！'];
const script=core+'\n'+read('practice.js')+'\nconst ADDED_AUDIO='+JSON.stringify(added)+';\nconst CELEBRATION_AUDIO='+JSON.stringify(cheer)+';\n'+read('revision.js')+'\n'+read('pragmatics.js')+'\n'+read('voice.js')+'\n'+read('email.js')+'\n'+read('mobile.js')+'\n'+read('conversation.js')+'\nrender();\n';
new vm.Script(script);
let shell=read('shell.html').replace('V0.5','V0.7').replace('</style>',()=>read('revision.css')+'</style>');
// Dev navigation leads to the same live course flow as the lesson menu.
shell=shell.replace('<option value="feedback">反馈示例</option>','').replace('<option value="prep">模拟准备</option>','');
require('./make-icons.cjs');
for(const file of ['install.html','offline.html','service-worker.js'])fs.copyFileSync(file,path.resolve('..',file));
fs.writeFileSync('../index.html',shell.replace('__SCRIPT__',()=>script));
console.log('Built V0.7: '+Buffer.byteLength(script)+' script bytes; '+rows.length+' new voice clips.');
