const {parentPort}=require('node:worker_threads'),path=require('node:path');
const sherpa=require('sherpa-onnx-node');
const modelDir=process.env.MODEL_DIR||path.join(__dirname,'models','sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17');
const recognizer=new sherpa.OfflineRecognizer({featConfig:{sampleRate:16000,featureDim:80},modelConfig:{senseVoice:{model:path.join(modelDir,'model.int8.onnx'),language:'zh',useInverseTextNormalization:1},tokens:path.join(modelDir,'tokens.txt'),numThreads:Number(process.env.ASR_THREADS||2),provider:'cpu',debug:0}});
parentPort.postMessage({ready:true,rss:process.memoryUsage().rss});
parentPort.on('message',({id,pcm})=>{
 try{const bytes=Buffer.from(pcm),samples=new Float32Array(bytes.length/2);for(let i=0;i<samples.length;i++)samples[i]=bytes.readInt16LE(i*2)/32768;const stream=recognizer.createStream();stream.acceptWaveform({sampleRate:16000,samples});recognizer.decode(stream);const result=recognizer.getResult(stream);parentPort.postMessage({id,text:result.text||'',rss:process.memoryUsage().rss})}
 catch{parentPort.postMessage({id,error:true,rss:process.memoryUsage().rss})}
});
