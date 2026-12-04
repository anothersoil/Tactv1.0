// Keep test profiles and child-process temporary files inside the project drive.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../checks/test-runtime'),profiles=path.join(root,'browser-profiles'),tmp=path.join(root,'tmp');
for(const dir of [profiles,tmp])fs.mkdirSync(dir,{recursive:true});
process.env.TEMP=tmp;process.env.TMP=tmp;process.env.TMPDIR=tmp;
const created=new Set();
function makeProfile(prefix){if(!/^tact-[a-z0-9-]+-$/.test(prefix))throw Error('Unexpected browser test prefix');const dir=fs.mkdtempSync(path.join(profiles,prefix));created.add(dir);return dir}
function removeProfile(dir){
 if(!created.has(dir))throw Error('Refusing to remove a profile not created by this test');
 const actual=fs.realpathSync(dir),base=fs.realpathSync(profiles)+path.sep;
 if(!actual.startsWith(base))throw Error('Test profile escaped the project');
 fs.rm(actual,{recursive:true,force:true,maxRetries:20,retryDelay:100},err=>{if(err)console.warn('Test profile retained on project drive:',dir);else created.delete(dir)});
}
module.exports={makeProfile,removeProfile,tmp};
