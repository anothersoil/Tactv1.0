const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
// Use the built application, including its real course data and feedback renderer.
const setup=fs.readFileSync(path.join(__dirname,'qa.cjs'),'utf8').split('const ids=')[0];
const sandbox={require,__dirname,console,setTimeout,clearTimeout};vm.runInNewContext(setup+';globalThis.evaluate=run;',sandbox);const run=sandbox.evaluate;
const valid={
 I01:['三点可以，我们在哪碰面？','好嘞，那就到时见','我到的时候给你打个电话'],
 I02:['周四不可以，周六怎么样？','14:30吧','行，就那儿碰头'],
 I03:['你哪天有时间？','不急，确定了告诉我就行','拜，下次再聊'],
 C01:['谢啦！','学校旁边那个公园里','那天的夕阳特别美'],
 C02:['谢谢','我想唱《茉莉花》','我会反复模仿原唱'],
 C03:['谢谢大家喜欢','摄影是我做的','选曲和配乐都是小林做的'],
 G01:['还可以，最近在备考','在写论文呢','借你吉言，也祝你顺利'],
 G02:['你通常在哪跑啊？','我喜欢骑行','这周末要加班，改天吧'],
 G03:['不了，时候不早了，我先回去啦','回头见！','放心，我会小心的'],
 H01:['能借我一把雨伞用用吗？','雨停了就给你送回来','行，记住了'],
 H02:['老师能示范一下吗？','比如买东西的时候怎么说？','还没弄懂，能再举个例子吗？'],
 H03:['那等你忙完再说吧','行，就这么定了','我微信上发张截图给你'],
 A01:['劳驾，能让条路吗？','谢啦','知道了，我会小心的'],
 A02:['抱歉让你等了，再过5分钟就到，你先进去吧','我给你打电话','收到，等会找你'],
 A03:['能先发照片给我吗？','16:00之前行吗？','收到，多谢你啦']
};
const cases=[];for(const [id,rows] of Object.entries(valid))rows.forEach((s,t)=>cases.push([id,t,s,'fit']));
cases.push(
 ['I01',0,'三点可以，我们在哪碰面？','fit'],['I01',0,'没问题，在哪儿碰头？','fit'],['I01',0,'我们在哪里集合？','fit'],
 ['I01',0,'不是不可以，在哪儿见？','fit'],['I03',1,'不是明天见，是明天再联系','fit'],['I01',0,'好呀','suggestion'],['I01',0,'我不想去，在哪里见？','adjust'],['I01',0,'三点不可以，我们在哪里见？','adjust'],
 ['I01',0,'四点可以，我们在哪里见？','adjust'],['I01',0,'银行今天开门','uncertain'],
 ['I01',2,'我不给你发消息，我会打电话','fit'],['I01',2,'我不会给你发消息','uncertain'],
 ['I02',0,'周四没空，周六也不行','adjust'],['I02',0,'周四可以，周六也可以','adjust'],
 ['I02',0,'周四没空，周六可以','fit'],['I02',0,'周四不方便，周六也没时间','adjust'],
 ['I03',0,'好呀，明天去书店见面怎么样？','fit'],['I03',1,'好，明天书店见','adjust'],
 ['I03',1,'不急，等你确定了再说','fit'],['I03',1,'好，明天再联系','fit'],
 ['C01',0,'不客气','adjust'],['C01',0,'谢谢你的夸奖','fit'],['C02',0,'哪里哪里','fit'],
 ['C02',0,'没有没有，你唱得更好','fit'],['C03',0,'多谢','fit'],
 ['C03',1,'我不负责摄影，是小林拍的','adjust'],['C03',2,'小林不负责音乐，是我负责的','adjust'],
 ['G02',2,'这周末没空，下次吧','fit'],['G02',2,'没问题，算我一个','fit'],
 ['G03',0,'谢谢，再喝一杯','uncertain'],['H01',0,'我不想借伞','uncertain'],['H01',0,'伞不用借了','uncertain'],
 ['H02',0,'可以再举一个例子吗','fit'],['H03',0,'你必须现在帮我','adjust'],
 ['H03',0,'不用现在就帮我，等你有空再说','fit'],['H03',0,'不用赶紧，明天有空再帮我','fit'],
 ['A01',0,'你必须给我让开','adjust'],['A01',0,'不好意思','uncertain'],
 ['A02',0,'对不起，让你等了，我马上就到，你不必等我','fit'],['A02',0,'对不起','suggestion'],
 ['A03',0,'可以给我拍一张笔记的照片吗','fit'],['A03',1,'明天下午','adjust'],['A03',1,'不用等明天，今天下午就给我吧','fit'],
 ['A03',1,'我明天下午不要，今天可以吗','fit'],['A03',2,'感谢，辛苦了','fit']
);
const failures=[];for(const [id,t,text,status] of cases){const f=run(`pragmaticFeedback(${JSON.stringify(id)},${JSON.stringify(text)},${t})`);if(f.status!==status)failures.push({id,t,text,expected:status,actual:f.status,issues:f.issues,missing:f.requirements.filter(r=>!r.optional&&!r.evidence).map(r=>r.label)});if(status==='fit'&&f.status==='fit')assert(!f.example,'Correct replies should not get compulsory rewrites');}
for(const id of Object.keys(valid))for(let t=0;t<3;t++){const a=run(`analyzeReply('${id}','宇宙的尽头是冰淇淋',${t})`);assert.equal(a.status,'uncertain');}
assert.notEqual(run("pragmaticFeedback('I01','好呀',0).cn"),run("pragmaticFeedback('I01','三点可以，我们在哪碰面？',0).cn"));
assert.deepEqual(failures,[]);console.log(`PASS: ${cases.length} independent paraphrase/conflict cases, 45 off-topic cases; one feedback focus, no mandatory rewrites for correct replies.`);
