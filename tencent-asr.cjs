function safeCloudError(error){
 const code=String(error.code||'');
 if(/UserHasNo(Free)?Amount|ServiceIsolate|ResourceUnavailable|LimitExceeded/.test(code))return {kind:'quota',status:429,code:'QUOTA_EXHAUSTED',error:'本课堂的语音额度暂不可用，请改用文字回答并告知老师。',error_en:'Voice allowance is unavailable. Please type your reply and tell your teacher.'};
 if(/AuthFailure|UnauthorizedOperation|UserNotRegistered|ErrorConfigure|InvalidParameter/.test(code))return {kind:'config',status:503,code:'SPEECH_CONFIGURATION',error:'老师的语音服务需要检查配置，请先输入文字作答。',error_en:'The speech service needs teacher setup. Please type your reply for now.'};
 if(/ErrorRecognize/.test(code))return {kind:'empty',status:422,code:'NO_SPEECH',error:'没有识别出清楚的语音，请重新说一句。',error_en:'No clear speech recognised. Please record again.'};
 return {kind:'network',status:503,code:'SPEECH_CONNECTION',error:'语音服务暂时连接不上，可以稍后重试这段录音。',error_en:'Speech service unavailable. You can retry this recording shortly.'};
}
function createTencentRecognizer(env=process.env,injectedClient){
 let client=injectedClient;
 if(!client){
  if(!env.TENCENTCLOUD_SECRET_ID||!env.TENCENTCLOUD_SECRET_KEY)throw Object.assign(Error('Missing speech credentials'),{code:'MISSING_SPEECH_CREDENTIALS'});
  const {asr}=require('tencentcloud-sdk-nodejs-asr');
  client=new asr.v20190614.Client({credential:{secretId:env.TENCENTCLOUD_SECRET_ID,secretKey:env.TENCENTCLOUD_SECRET_KEY},region:'',profile:{signMethod:'TC3-HMAC-SHA256',httpProfile:{endpoint:'asr.tencentcloudapi.com',reqMethod:'POST',reqTimeout:45}}});
 }
 return async pcm=>{
  const bytes=Buffer.from(pcm);if(bytes.length<8000||bytes.length>960000||bytes.length%2)throw Object.assign(Error('Invalid classroom audio'),{code:'InvalidParameter.Audio'});
  // Preserve hesitations, wording and Chinese numbers for the lesson feedback.
  const result=await client.SentenceRecognition({EngSerViceType:'16k_zh',SourceType:1,VoiceFormat:'pcm',Data:bytes.toString('base64'),DataLen:bytes.length,FilterDirty:0,FilterModal:0,FilterPunc:0,ConvertNumMode:0,WordInfo:0});
  return String(result.Result||'').trim();
 };
}
module.exports={createTencentRecognizer,safeCloudError};
