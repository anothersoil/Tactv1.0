const fs=require('fs'),vm=require('vm'),path=require('path');process.chdir(__dirname);
const core=fs.readFileSync('core.js','utf8'),ctx={};vm.createContext(ctx);
const catalog=core.match(/const CATALOG=(.*);/)[1];
vm.runInContext('const CATALOG='+catalog+';CATALOG.I01={id:"I01"};'+fs.readFileSync('practice.js','utf8')+';globalThis.rows=Object.values(PRACTICE).flatMap(p=>p.turns.flatMap(t=>[t.prompt,t.reference]));',ctx);
const rows=[...new Map(ctx.rows.map(x=>[x[0],x])).values(),['恭喜你，完成这一课！你又进步了一点点。继续加油！']];
fs.writeFileSync('new-phrases.json',JSON.stringify(rows,null,2));fs.mkdirSync('audio',{recursive:true});console.log(rows.length+' phrases');
