const assert=require('node:assert/strict');
const {createTencentRecognizer,safeCloudError}=require('../tencent-asr.cjs');
const pcm=Buffer.alloc(32000,20);let count=0;
const recognizer=createTencentRecognizer({}, {async SentenceRecognition(params){count++;assert.equal(params.EngSerViceType,'16k_zh');assert.equal(params.VoiceFormat,'pcm');assert.equal(params.DataLen,pcm.length);assert.deepEqual(Buffer.from(params.Data,'base64'),pcm);assert.equal(params.FilterModal,0);assert.equal(params.ConvertNumMode,0);return {Result:' 好呀，在哪家咖啡店见？ '}}});
(async()=>{
 assert.equal(await recognizer(pcm),'好呀，在哪家咖啡店见？');assert.equal(count,1);
 await assert.rejects(()=>recognizer(Buffer.alloc(960002)));assert.equal(count,1);
 const quota=Object.assign(Error('provider details must not reach students'),{code:'FailedOperation.UserHasNoFreeAmount'}),unavailable=createTencentRecognizer({}, {async SentenceRecognition(){throw quota}});
 await assert.rejects(()=>unavailable(pcm),quota);const mapped=safeCloudError(quota);assert.equal(mapped.status,429);assert.equal(mapped.code,'QUOTA_EXHAUSTED');assert(!JSON.stringify(mapped).includes(quota.message));
 assert.equal(safeCloudError({code:'AuthFailure.SecretIdNotFound'}).status,503);assert.equal(safeCloudError({code:'FailedOperation.ErrorRecognize'}).status,422);assert.equal(safeCloudError({code:'ETIMEDOUT'}).status,503);
 assert.throws(()=>createTencentRecognizer({}),{code:'MISSING_SPEECH_CREDENTIALS'});
 // Initialising the official SDK with dummy credentials must not contact the cloud.
 assert.equal(typeof createTencentRecognizer({TENCENTCLOUD_SECRET_ID:'test-only-id',TENCENTCLOUD_SECRET_KEY:'test-only-key'}),'function');
 console.log('PASS: official SDK initialises; PCM body, unaltered speech options, size limits, no automatic retries, quota/config/network error handling. Mocked provider only; no real Tencent API call.');
})().catch(e=>{console.error(e);process.exitCode=1});
