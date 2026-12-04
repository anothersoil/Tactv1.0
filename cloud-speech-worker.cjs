const {parentPort}=require('node:worker_threads');
const {createTencentRecognizer,safeCloudError}=require('./tencent-asr.cjs');
const recognize=createTencentRecognizer();
parentPort.postMessage({ready:true,rss:process.memoryUsage().rss});
parentPort.on('message',async({id,pcm})=>{
 try{parentPort.postMessage({id,text:await recognize(pcm),rss:process.memoryUsage().rss})}
 catch(e){parentPort.postMessage({id,error:true,cloudError:safeCloudError(e),rss:process.memoryUsage().rss})}
});
