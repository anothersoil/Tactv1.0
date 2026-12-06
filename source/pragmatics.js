// One focus: does this reply fit the current exchange? Local rules are evidence,
// not an exhaustive language model. Unrecognised wording is never labelled wrong.
const OPTIONAL_GOALS={'C02:0':[1],'C03:0':[1],'G01:0':[1],'H02:0':[0],'A03:0':[0]};
const PLACE_QUESTION='哪[里儿边]|何处|什么地方|啥地方|哪.{0,8}(见|碰面|碰头|会合|集合|等|咖啡|店|馆|跑)|在何';
const EXTRA_MATCH={
 'I01:0:0':'没问题|当然|有时间|没安排|能来|能去|去得了|约好了|就这么定|[三3](点|[:：]00).{0,5}(行|可以|方便|没问题)',
 'I01:0:1':PLACE_QUESTION,
 'I01:1:0':'行[啊呀的]?|好的|好嘞|收到|就这么定|到时候见|到时见|不见不散|约好了',
 'I02:0:0':'不可以|腾不出时间|走不开|赶不过去|有安排|不太方便|不太行|要上课|得上课|要工作|要加班',
 'I02:0:1':'星期六|礼拜六|周六|周末',
 'I02:1:0':'[0-9]{1,2}[:：][0-9]{2}|两点|十二点半|六点半',
 'I02:2:0':'就那里|就那儿|到时候见|不见不散|约好了',
 'I03:0:0':'当然|没问题|有兴趣|一起去|想看看|想逛逛',
 'I03:0:1':'哪[天日]|何时|几号|什么时候|[明后]天.{0,8}(吗|呢|怎么样|如何)|周[一二三四五六日天末].{0,8}(吗|呢|怎么样|如何)|有时间|啥时候',
 'I03:2:0':'拜|再聊|下次再见|下次再聊|回头见|保重',
 'I03:1:0':'收到|不急|不着急|到时再说|等.{0,8}(确定|确认|答复)|定了告诉我',
 'C01:0:0':'谢啦|谢了|谢你|你也|你也是|哪里的话|不敢当|谬赞|哪有|没有没有',
 'C01:1:0':'附近.{0,8}公园|校园里|校园内|校门口|学校旁边',
 'C01:2:0':'构图|色彩|夕阳|日落|日出|氛围|景色|感觉|很美|特别美|有意义|让人.{0,4}(放松|舒服|开心)|记录.{0,6}(生活|朋友|瞬间)|那天.{0,6}(开心|快乐)',
 'C02:0:0':'谢啦|谢了|谢你|不敢当|哪有|没有没有|你也唱得',
 'C02:1:0':'没想好|没选好|随便|都行|都可以|月亮代表我的心|茉莉花|青花瓷|童话|小幸运',
 'C02:2:0':'模仿|反复|每天.{0,6}(学|唱|练)|唱几遍|边听边唱|练声|跟唱|一遍一遍',
 'C03:0:0':'谢啦|谢了|谢你|不敢当|哪有|没有没有',
 'C03:0:1':'合作|一起|团队|伙伴|组员|大家|小林',
 'C03:1:0':'镜头|摄影|拍照|照片|拍摄',
 'C03:2:0':'音乐|配乐|选歌|选曲|背景音|伴奏|BGM|bgm',
 'G01:0:0':'还不错|还可以|还好|蛮好|挺顺利|挺充实|老样子|就那样|还成|马马虎虎|不太好|不太顺|焦虑|压力|学汉语|备考|复习',
 'G01:0:1':'你呢|您呢|你.{0,6}(怎么样|如何|还好吗)|你最近',
 'G01:1:0':'读|备考|打工|实习|写论文|写作业|复习|练|上学|做饭|照顾|运动|看电影|打球|听课|研究',
 'G01:2:0':'谢啦|谢了|谢你|借你吉言|承你吉言|也祝你|你也|一起加油|我会努力|托你吉言',
 'G02:0:0':PLACE_QUESTION,
 'G02:1:0':'骑行|登山|徒步|羽毛球|乒乓球|篮球|足球|网球|滑雪|滑冰|武术|太极|拳击|跳绳|有氧|健走|宅|不爱动',
 'G02:2:0':'没问题|算我一个|一起吧|一起去|约起来|不了|不去|改天|下次吧|要上课|要加班|有安排|抽不开身',
 'G03:0:0':'回去了|走了|该回去|先回去|得回去|不打扰|时候不早|改天再聊',
 'G03:1:0':'拜|拜拜|再聊|回头见|回头联系|下次再见|有空再聚|有空再聊|下回见|保重',
 'G03:2:0':'收到|放心|谢啦|谢了|谢你|会小心|记住了|知道了|你也',
 'H01:0:0':'借.{0,10}(雨伞|伞)|伞.{0,10}(借|用)|用.{0,8}(雨伞|伞)|借我.{0,3}(一下|一把)|借我用用',
 'H01:1:0':'一会儿|一会|待会|过会|稍后|等会|明早|明晚|明儿|这周|星期|礼拜|雨停|放学|课后|[0-9]{1,2}[:：][0-9]{2}',
 'H01:2:0':'收到|记住了|到时见|就那里|就那儿|没问题|行',
 'H02:0:0':'没弄懂|没理解|不太明白|不太清楚|还不清楚|还没懂|有点糊涂',
 'H02:0:1':'例子|举例|举.{0,6}例|示范|演示|打个比方|造.{0,3}句',
 'H02:1:0':'日常|生活|买|卖|购物|点餐|借书|校园|课堂|宿舍|食堂|交通|坐车|租房|问路|医院|看病|考试|图书馆|都行|随便|都可以',
 'H02:2:0':'清楚了|知道怎么用了|学会了|理解了|了解了|懂啦|还不太明白|再举|没听清|没弄懂',
 'H03:0:0':'没事|没关系|没问题|不着急|不急|你先忙|你忙完|等你忙完|那就|那我们|等你有空',
 'H03:0:1':'哪天|几号|何时|啥时候|改日|之后|以后|忙完|有时间|空了|下课|晚点|明[早晚天]|等你有空',
 'H03:1:0':'收到|就这么定|约好了|到时候见|到时见|行',
 'H03:2:0':'拍.{0,4}(张|个)?.{0,3}(照|照片)|传给|传你|邮件|发过去|发过来|发一下|发张|发份|截图',
 'A01:0:0':'让让|让开一下|让个路|让条路|让个位置|过一过|让我过|能过吗|能让开吗|麻烦让开|借个道|劳驾|借个光',
 'A01:1:0':'谢啦|谢了|谢你|多谢|辛苦了|感谢|麻烦了',
 'A01:2:0':'收到|明白|记住|会小心|谢啦|谢了|谢你',
 'A02:0:0':'久等了|让你等|抱歉|不好意思|对不起',
 'A02:0:1':'五分|5分|马上就到|快到|一会儿到|一会到|再等.{0,4}分钟',
 'A02:0:2':'先入场|先进|先去|先坐|先就座|别等|不要等|不必等|不用等|不用管我',
 'A02:1:0':'微信|短信|电话|消息|发你|发个信息|发信息|联系你|给你打|门口等|入口等|出口等|大厅等',
 'A02:2:0':'收到|知道了|明白|记住了|就这样|谢啦|谢了|谢你',
 'A03:0:0':'今天.{0,10}(用|复习|看|需要)|马上.{0,8}(复习|用)|急用|急着',
 'A03:0:1':'传.{0,5}(照片|图片|我|给)|发.{0,5}(照|图|一份)|扫描|电子版|微信.{0,5}我',
 'A03:1:0':'[0-9]{1,2}[:：][0-9]{2}|一会儿|一会|待会|稍后|尽快|马上|放学|下课|晚饭前|睡前|午饭前',
 'A03:2:0':'收到|谢啦|谢了|谢你|多谢|太感谢|辛苦了|麻烦你了|这样就行'
};
// Why each response works, expressed in the current turn rather than three scores.
const PRAGMATIC_SUCCESS={
 I01:[['确认了能赴约','问清了见面地点'],['确认了已经说好的见面安排'],['给出了到达后的联络办法']],
 I02:[['说明了原时间不方便','主动商量了另一个日期'],['给出了能继续商量的具体时间'],['回应了见面地点的安排']],
 I03:[['接住了邀约','在商量日期，没有把邀约当作已经定好'],['给对方留下了确认安排的时间'],['自然地结束了这次聊天']],
 C01:[['接住了朋友的称赞'],['回答了照片是在哪里拍的'],['说明了喜欢照片的具体原因']],
 C02:[['接住了朋友对唱歌的称赞','补充了自己的练习经历'],['回应了下一首想学什么歌'],['说清了练歌的方法']],
 C03:[['接住了对作品的称赞','把同伴的贡献也说了出来'],['承认了自己承担的工作，不必一味谦让'],['说明了同伴的分工']],
 G01:[['回应了对方对近况的关心','也给了对方分享近况的机会'],['说出了最近在做的事'],['回应了同学的祝福']],
 G02:[['顺着跑步的话题追问地点'],['分享了自己的运动偏好'],['让朋友知道你是否参加运动']],
 G03:[['给出了离开的信号，对方能明白你要走了'],['接住了对方的道别'],['回应了朋友临别时的关心']],
 H01:[['把借伞的需要说清楚了'],['让朋友知道什么时候能拿回伞'],['确认了归还伞的地点']],
 H02:[['说明了还不理解的地方','具体说明了希望老师怎样帮助你'],['给了老师举例的场景'],['让老师知道你是否理解了']],
 H03:[['尊重了对方现在不方便','为求助商量了下一步'],['确认了对方能帮忙的时间'],['回应了对方先看题目的请求']],
 A01:[['让挡路的人知道你想通过'],['回应了对方让路的帮助'],['回应了对方的提醒']],
 A02:[['照顾到了朋友等待的感受','给出了到达时间','提出了减少等待影响的办法'],['让朋友知道到达后怎么找到你'],['确认了按座位号会合的办法']],
 A03:[['说清了今天还需要笔记','提出了拿到笔记的具体办法'],['给出了今天能拿到笔记的时间'],['回应了朋友愿意补救的安排']]
};
function matchReplyEvidence(pattern,text,allowInternalNegative=false){
 for(const m of text.matchAll(new RegExp(pattern,'gu'))){
  const before=text.slice(Math.max(0,m.index-8),m.index);
  const negative=/(?:不想|不愿|不需要|不用|不要|没有|并不|不是|不|没|别|不用等到|不用等|别等到)$/.test(before);
  if(allowInternalNegative&&/(?:不是|并非|并不是)$/.test(before))continue;
  const doubleNegative=/(?:不是不|不是没|并非不)$/.test(before);
  if(negative&&!doubleNegative&&!/^(没|不|别)/.test(m[0]))continue;
  if(!allowInternalNegative&&!/^(没|不|别)/.test(m[0])&&(/(?:不(?:会|想|打算|准备|能)|没(?:有)?)(?:再|给[你您他]|向[你您他])*$/.test(before)||/不(?:用|想|要|愿意|会|能|打算|需要|负责)/.test(m[0])))continue;
  // A time explicitly rejected in the same clause is not a proposed time.
  if(/^(明天|后天|下周)$/.test(m[0])&&/^(?:上午|下午|晚上)?(?:不行|不要|不可以|没空|不方便)/.test(text.slice(m.index+m[0].length)))continue;
  if(/^(好|行)$/.test(m[0])&&!/(?:^|[，。！？!?；;,]|那|嗯|当然)$/.test(before))continue;
  return m[0];
 }
 return '';
}
function analyzeReply(id,raw,index){
 const t=PRACTICE[id].turns[index],text=raw.normalize('NFKC').replace(/\s+/gu,''),key=id+':'+index;
 const requirements=t.requirements.map((r,i)=>({...r,optional:(OPTIONAL_GOALS[key]||[]).includes(i),evidence:matchReplyEvidence('(?:'+r.pattern+')|(?:'+(EXTRA_MATCH[key+':'+i]||'(?!)')+')',text)}));
 // A relevant follow-up question can itself show acceptance/interest.
 if(id==='I01'&&index===0&&requirements[1].evidence&&!requirements[0].evidence)requirements[0].evidence=requirements[1].evidence;
 if(id==='I03'&&index===0&&requirements[1].evidence&&!requirements[0].evidence)requirements[0].evidence=requirements[1].evidence;
 if(id==='H03'&&index===0&&requirements[1].evidence&&!requirements[0].evidence)requirements[0].evidence=requirements[1].evidence;
 const issues=[];
 const issue=(pattern,cn,en,example)=>{const evidence=matchReplyEvidence(pattern,text,true);if(evidence)issues.push({evidence,cn,en,example})};
 if(id==='I01'&&index===0)issue('没空|没时间|去不了|不能去|不行|不可以|不想去|不去了','这表示不能赴约，与题设“三点有空、想去喝咖啡”不同。生活中当然可以拒绝；这次请练习接受邀请。','This declines the invitation. Declining is valid, but this scenario asks you to accept.', '三点可以，我们在哪碰面？');
 if(id==='I03'&&index<2&&!/[明后]天.{0,8}见.{0,5}(吗|呢|如何|怎么样|可以)/.test(text))issue('明天.{0,5}见|明早见','这里把见面日期说定了，但对方还没有确认；“明天告诉你”只是明天回复。','This treats a meeting date as confirmed, but tomorrow is only the time for a reply.','好，我等你消息。');
 if(id==='I02'&&index===0)issue('(周四|星期四|礼拜四)(?:我|也|都|当然|是|有时间)*(可以|有空|没问题)','这让朋友以为周四仍能见面，与题设周四没空不同。','This makes Thursday sound available, contrary to the scenario.','周四我没空，周六可以吗？');
 if(id==='I01'&&index===0)issue('(?:[四五六七八九十两]|[1246789]|1[026789]|2[0-3])点(?:可以|行|见|没问题)','你给出了另一个时间；本轮朋友约的是三点，可以确认三点，或明确提出改约。','You gave a different time. The invitation is for three; confirm it or explicitly ask to change it.','三点可以，我们在哪碰面？');
 if(id==='I02'&&index===0)issue('(周六|星期六|礼拜六)(?:我|也|都|还)?(?:不行|不可以|没空|没时间|不方便|不能去)','这又否定了周六，朋友还不知道哪天能见。题设中周六有空，可以把这个备选日期说清楚。','This rules out Saturday as well, leaving no available date. In this scenario Saturday is free.','周四不行，周六可以吗？');
 if(id==='C03'&&index===1)issue('我不负责(?:拍照|摄影|拍摄)|我负责(?:音乐|配乐)|小林(?:负责|拍了|拍的)(?:摄影|照片|拍照)','这与本轮分工不同：你负责拍照，小林负责音乐。可以直接承认自己的贡献，不必把工作都让给同伴。','The roles are reversed: you did the photography and Lin handled music. You can acknowledge your own contribution.','我负责拍照。');
 if(id==='C03'&&index===2)issue('小林不负责(?:音乐|配乐)|小林负责(?:摄影|拍照)','这里把小林的分工说反了；题设中小林负责音乐。','This reverses Lin’s role; in the scenario Lin handled the music.','小林负责音乐。');
 if(id==='A03'&&index===1)issue('明天|后天|下周','这个时间晚于今天复习的需要，可以把拿笔记的时间提前。','This is later than today’s revision need. Suggest an earlier time.','今天下午可以吗？');
 if(/^C/.test(id)&&index===0)issue('不客气|不用谢','这通常是在回应道谢；这里对方在夸你，用“谢谢”回应会更贴合。','This normally answers thanks. Here your friend is giving a compliment.','谢谢，你这么说我很开心。');
 if(id==='H03'&&index===0)issue('必须|赶紧|马上帮|现在就帮','对方已说现在没空，这样催促会增加压力，可以改为商量其他时间。','They have said they are busy. Pressing them adds pressure; offer another time.','没关系，你明天有空吗？');
 if((/^H/.test(id)||id==='A01')&&index===0&&!issues.length)issue('必须|赶紧|快点给我','这会让请求听起来像命令。把需要说清楚，再给对方商量的空间。','This makes a request sound like an order. State the need and leave room to respond.',t.reference[0]);
 const chinese=/[\u3400-\u9fff]/.test(text),essential=requirements.filter(r=>!r.optional),met=essential.filter(r=>r.evidence),ready=chinese&&essential.every(r=>r.evidence)&&!issues.length;
 const status=issues.length?'adjust':ready?'fit':met.length?'suggestion':'uncertain';
 return {requirements,issues,errors:[],chinese,ready,status};
}
function pragmaticFeedback(id,raw,index){
 const a=analyzeReply(id,raw,index),t=PRACTICE[id].turns[index],reasons=PRAGMATIC_SUCCESS[id][index];
 const present=a.requirements.map((r,i)=>({...r,reason:reasons[i]})).filter(r=>r.evidence);
 const quote=s=>'“'+s.slice(0,32)+(s.length>32?'…':'')+'”';
 if(!a.chinese)return {...a,title:'试着用中文接话',cn:'这次还没有识别到中文回答，可以用中文再说一句。',en:'Try one reply in Chinese.',example:''};
 if(a.issues.length){const i=a.issues[0];return {...a,title:'这处可以换个说法',cn:quote(i.evidence)+'：'+i.cn,en:i.en,example:i.example};}
 if(a.ready){
  const unique=present.filter((r,i,list)=>list.findIndex(x=>x.evidence===r.evidence)===i).slice(0,2);
  return {...a,title:'接得很合适',cn:unique.map(r=>quote(r.evidence)+r.reason).join('；')+'。',en:'Your reply works here: you '+unique.map(r=>r.en.toLowerCase()).join(' and ')+'.',example:''};
 }
 const missing=a.requirements.find(r=>!r.optional&&!r.evidence);
 if(a.status==='suggestion'){
  const found=present[0];return {...a,title:'接上了，还能更清楚',cn:quote(found.evidence)+found.reason+'。'+(id==='I01'&&index===0?'地点还没说定，问清楚后才方便碰面。':missing.why),en:'You '+found.en.toLowerCase()+'. '+missing.whyEn,example:missing.example};
 }
 return {...a,title:'这句我还不能确定',cn:'我还不能确定'+quote(raw)+'怎样接上这轮对话；不会因此判你答错。可以继续聊，也可以换个说法再试。',en:'I cannot confidently interpret this reply in context. That does not mean it is wrong. Continue, or try another wording.',example:''};
}
function coach(u,raw,index){
 const f=pragmaticFeedback(u.id,raw,index);
 return '<section class="pragmatic-feedback" data-status="'+f.status+'" aria-label="语用反馈"><div class="feedback-heading"><span>'+bi('语用反馈','In this conversation')+'</span><strong>'+bi(f.title,({fit:'Fits the exchange',suggestion:'A little clearer',adjust:'Try a different expression',uncertain:'Not sure yet'})[f.status])+'</strong></div><p>'+bi(f.cn,f.en)+'</p>'+'<div class="reference-reply"><strong>'+bi('参考回答 · 不止一种说法','One possible reply')+'</strong>'+voiced(PRACTICE[u.id].turns[index].reference)+'</div>'+'</section>';
}
