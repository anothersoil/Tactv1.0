const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{pipeline}=require('node:stream/promises'),{Readable}=require('node:stream'),{execFileSync}=require('node:child_process');
const name='sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17',root=path.resolve(__dirname,'../models'),target=path.join(root,name);
const hashes={'model.int8.onnx':'c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51','tokens.txt':'f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc'};
async function valid(dir){try{for(const [file,hash]of Object.entries(hashes)){const h=crypto.createHash('sha256');for await(const b of fs.createReadStream(path.join(dir,file)))h.update(b);if(h.digest('hex')!==hash)return false}return true}catch{return false}}
(async()=>{if(await valid(target)){console.log('Speech model hashes verified.');return}
 fs.mkdirSync(root,{recursive:true});const temp=fs.mkdtempSync(path.join(root,'.download-'));
 try{
  const archive=path.join(temp,'model.tar.bz2'),url='https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/'+name+'.tar.bz2';
  console.log('Downloading the teacher server speech model…');const response=await fetch(url,{signal:AbortSignal.timeout(600000)});if(!response.ok)throw Error('Model download HTTP '+response.status);
  await pipeline(Readable.fromWeb(response.body),fs.createWriteStream(archive));
  // Extract only fixed regular-file paths; no archive-supplied symlinks or other files.
  const listing=execFileSync('tar',['-tvjf',archive],{encoding:'utf8',maxBuffer:1048576});
  const files=[...Object.keys(hashes),'LICENSE'];
  for(const file of files){const member=name+'/'+file;const line=listing.split('\n').find(l=>l.endsWith(' '+member));if(!line?.startsWith('-'))throw Error('Unexpected model archive entry: '+file)}
  execFileSync('tar',['-xjf',archive,'-C',temp,...files.map(f=>name+'/'+f)],{stdio:'inherit'});
  const extracted=path.join(temp,name);if(!await valid(extracted))throw Error('Model hash mismatch. Refusing to install.');
  fs.mkdirSync(target,{recursive:true});for(const file of files)fs.copyFileSync(path.join(extracted,file),path.join(target,file));console.log('Speech model downloaded and verified.');
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
