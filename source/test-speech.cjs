const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const origin='http://127.0.0.1:'+(process.env.TACT_PORT||8766);
function pcm(file){const b=fs.readFileSync(file);let offset=12,fmt,data;while(offset+8<=b.length){const name=b.toString('ascii',offset,offset+4),size=b.readUInt32LE(offset+4);if(name==='fmt ')fmt={channels:b.readUInt16LE(offset+10),rate:b.readUInt32LE(offset+12),bits:b.readUInt16LE(offset+22)};if(name==='data')data=b.subarray(offset+8,offset+8+size);offset+=8+size+(size%2)}assert.equal(fmt.rate,16000);assert.equal(fmt.channels,1);assert.equal(fmt.bits,16);return data;}
(async()=>{
 const h=await(await fetch(origin+'/api/health')).json();assert(h.ready);
 const rows=JSON.parse(fs.readFileSync(path.join(__dirname,'new-phrases.json')));
 const cases=[['三点可以，我们在哪家咖啡店见？',/三点|3点/,/咖啡/],['我想学一首中文歌。',/中文歌/],['我到了给你发消息。',/消息/]];
 for(const [text,...checks] of cases){const i=rows.findIndex(r=>r[0]===text);assert(i>=0);const start=Date.now();const r=await fetch(origin+'/api/transcribe',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:pcm(path.join(__dirname,'audio',i+'.wav'))});const body=await r.json();assert(r.ok,JSON.stringify(body));for(const re of checks)assert(re.test(body.text),body.text);console.log(text,'→',body.text,'('+((Date.now()-start)/1000)+'s)');}
 const silent=await fetch(origin+'/api/transcribe',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:Buffer.alloc(32000)});assert.equal(silent.status,422);
 const blocked=await fetch(origin+'/api/transcribe',{method:'POST',headers:{Origin:'https://other.example','Content-Type':'application/octet-stream'},body:Buffer.alloc(32000)});assert.equal(blocked.status,403);
 console.log('PASS: real local Mandarin recognition, silence rejection and cross-origin rejection.');
})().catch(e=>{console.error(e);process.exitCode=1});
