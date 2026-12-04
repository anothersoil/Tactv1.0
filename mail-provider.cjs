const API_URL='https://api.brevo.com/v3/smtp/email';
function mailError(code,status=503){return Object.assign(new Error(code),{code,status})}
function createMailSender(env=process.env,fetchImpl=fetch){
 return async function sendCode(email,code){
  const result=await fetchImpl(API_URL,{
   method:'POST',signal:AbortSignal.timeout(15000),
   headers:{'api-key':env.BREVO_API_KEY,'Content-Type':'application/json',Accept:'application/json'},
   body:JSON.stringify({
    sender:{name:'言宜 Tact',email:env.EMAIL_FROM},to:[{email,removeTrackingPixel:true}],
    subject:'言宜 Tact — 邮箱验证码 / Your verification code',
    textContent:`你的言宜 Tact 邮箱验证码是：${code}\n\nYour verification code is: ${code}\n\n请在10分钟内，在刚才申请验证码的网页输入。验证码只能使用一次；重新申请后请使用最新邮件中的验证码。\nEnter this code within 10 minutes on the page where you requested it. Use the latest code if you requested another one. Each code works once.\n\n如果不是你本人申请，请忽略此邮件，也不要把验证码告诉他人。\nIf you did not request this email, ignore it. Do not share this code.`,
    tags:['tact-email-verification']
   })
  });
  // Do not log provider bodies: they may contain personal addresses or credentials.
  if(result.status===429)throw mailError('MAIL_LIMIT',429);
  if(!result.ok)throw mailError('MAIL_UNAVAILABLE');
  let data;try{data=await result.json()}catch{throw mailError('MAIL_UNAVAILABLE')}
  if(!data.messageId)throw mailError('MAIL_UNAVAILABLE');
 };
}
module.exports={createMailSender};
