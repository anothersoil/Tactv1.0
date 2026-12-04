// Build a small signed Android APK using official SDK tools, without Gradle.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),tools=path.join(root,'runtime/android-build');
const buildTemp=path.join(tools,'tmp');fs.mkdirSync(buildTemp,{recursive:true});
process.env.TEMP=buildTemp;process.env.TMP=buildTemp;process.env.TMPDIR=buildTemp;
const jdk=process.env.TACT_JDK_HOME||path.join(tools,'jdk',fs.readdirSync(path.join(tools,'jdk')).find(n=>n.startsWith('jdk-'))||'');
const sdk=process.env.TACT_ANDROID_SDK_HOME||path.join(tools,'sdk'),platform=path.join(sdk,'android-35/android.jar'),buildTools=path.join(sdk,'android-15');
const java=path.join(jdk,'bin/java.exe');
let classroom=process.env.TACT_CLASSROOM_URL;
const config=path.join(root,'runtime/android-classroom.json');
if(!classroom&&fs.existsSync(config))classroom=JSON.parse(fs.readFileSync(config,'utf8')).url;
if(!classroom)throw Error('Set TACT_CLASSROOM_URL to the teacher’s full HTTPS classroom link. Never use a cloud API key.');
const link=new URL(classroom);
if(link.origin!=='https://tact-classroom.onrender.com'||link.pathname!=='/'||link.search||!link.hash.startsWith('#join='))throw Error('Expected the full Tact HTTPS classroom link.');
const access=decodeURIComponent(link.hash.slice(6));if(!/^[\x20-\x7e]{1,128}$/.test(access)||access.trim()!==access)throw Error('Invalid classroom link');
const build=path.join(__dirname,'build'),res=path.join(build,'res'),classes=path.join(build,'classes'),dex=path.join(build,'dex'),gen=path.join(build,'gen');
for(const dir of [res,classes,dex,gen])fs.mkdirSync(dir,{recursive:true});
fs.cpSync(path.join(__dirname,'res'),res,{recursive:true});
const xml=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,"\\'");
fs.writeFileSync(path.join(res,'values/classroom.xml'),'<resources><string name="classroom_url" translatable="false">'+xml(classroom)+'</string></resources>');
fs.mkdirSync(path.join(res,'drawable'),{recursive:true});fs.copyFileSync(path.join(root,'assets/app/icon-512.png'),path.join(res,'drawable/icon.png'));
function run(file,args,env={}){const result=cp.spawnSync(file,args,{cwd:build,env:{...process.env,...env},windowsHide:true,encoding:'utf8'});if(result.status!==0)throw Error(path.basename(file)+' failed\n'+result.stdout+'\n'+result.stderr);return result.stdout;}
const aapt=path.join(buildTools,'aapt2.exe'),base=path.join(build,'base.apk');
run(aapt,['compile','--dir',res,'-o',path.join(build,'resources.zip')]);
run(aapt,['link','-I',platform,'--manifest',path.join(__dirname,'AndroidManifest.xml'),'--java',gen,'-o',base,path.join(build,'resources.zip')]);
function walk(dir,ext){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name),ext):e.name.endsWith(ext)?[path.join(dir,e.name)]:[])}
run(path.join(jdk,'bin/javac.exe'),['-encoding','UTF-8','--release','8','-classpath',platform,'-d',classes,...walk(path.join(__dirname,'src'),'.java'),...walk(gen,'.java')]);
run(java,['-cp',path.join(buildTools,'lib/d8.jar'),'com.android.tools.r8.D8','--lib',platform,'--min-api','26','--output',dex,...walk(classes,'.class')]);
run(path.join(jdk,'bin/jar.exe'),['uf',base,'-C',dex,'classes.dex']);
const aligned=path.join(build,'aligned.apk');run(path.join(buildTools,'zipalign.exe'),['-f','4',base,aligned]);
const signDir=path.join(root,'runtime/android-signing'),key=path.join(signDir,'tact-release.jks'),passFile=path.join(signDir,'password.json');
fs.mkdirSync(signDir,{recursive:true});
if(fs.existsSync(key)!==fs.existsSync(passFile))throw Error('Signing key/password pair incomplete. Restore the existing key; do not replace it.');
if(!fs.existsSync(key)){
 const password=crypto.randomBytes(36).toString('base64url');fs.writeFileSync(passFile,JSON.stringify({password}),{flag:'wx'});
 run(path.join(jdk,'bin/keytool.exe'),['-genkeypair','-keystore',key,'-storetype','JKS','-alias','tact','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Tact Classroom, O=Tact','-storepass:env','TACT_SIGN_PASS','-keypass:env','TACT_SIGN_PASS'],{TACT_SIGN_PASS:password});
}
const password=JSON.parse(fs.readFileSync(passFile,'utf8')).password,outDir=path.join(root,'deliverables');fs.mkdirSync(outDir,{recursive:true});
const output=path.join(outDir,'Tact-Android-v0.7.1.apk');
run(java,['-jar',path.join(buildTools,'lib/apksigner.jar'),'sign','--ks',key,'--ks-key-alias','tact','--ks-pass','env:TACT_SIGN_PASS','--key-pass','env:TACT_SIGN_PASS','--out',output,aligned],{TACT_SIGN_PASS:password});
const verification=run(java,['-jar',path.join(buildTools,'lib/apksigner.jar'),'verify','--verbose','--print-certs',output]);
fs.writeFileSync(path.join(outDir,'android-signature-verification.txt'),verification);
const sha=crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex');
fs.writeFileSync(output+'.sha256',sha+'  '+path.basename(output)+'\n');
fs.writeFileSync(path.join(outDir,'给老师-分发说明.txt'),'言宜 Tact 安卓课堂试用版 0.7.1\n\n把 Tact-Android-v0.7.1.apk 发给本班学生即可安装。支持 Android 8 及以上，需最新可用 Android System WebView / Chrome 和网络。首次录音需允许麦克风。\nAPK 包含本班课堂链接，不包含腾讯云或 Brevo 密钥；仅发给本班，不公开上传。更换课堂口令后需重新构建安装包，或在手机中选择用言宜打开新的课堂链接。\n苹果用户在课堂网页首页点“安装到手机”，用 Safari 按说明添加到主屏幕。无需购买苹果会员。\n录音/邮箱仍使用现有云服务，受原免费额度限制。学习记录仅保存在各设备，不跨设备同步。\n安装包已编译并验证签名；还需老师用实际安卓和苹果手机验证麦克风、邮箱、退出重开。\n请备份 runtime/android-signing 目录中的签名密钥与密码，勿发给学生或上传GitHub；丢失后无法用同一签名覆盖升级。\n');
console.log('Built '+output+' ('+fs.statSync(output).size+' bytes)\nSHA256 '+sha+'\nAPK signature verified. Classroom link and signing secrets were not printed.');
