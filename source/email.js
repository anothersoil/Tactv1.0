// Only the server validates codes and login cookies. No demo or fallback codes.
let emailAddress='',emailDigits='',emailBusy=false,emailMessage='',emailAvailable=false,emailChecked=false,emailLoading=null,emailUser='',emailPending=false,emailRetryAt=0,emailExpiresAt=0;
const emailRoute=()=>['entry','auth','verify','settings'].includes(page());
function emailEntryPage(){
 return '<div class="entry-greeting" aria-hidden="true">👋</div>'+(emailUser?'<p>'+bi('已验证邮箱：'+emailUser,'Verified email: '+emailUser)+'</p>'+buttonLink('home',bi('继续学习','Continue learning')):btn(bi('邮箱验证码登录','Sign in with an email code'),'login'))+'<div class="center"><button class="textbtn" data-action="guest">'+bi('先体验课程 →','Explore the lessons →')+'</button></div><p class="footer-note">'+bi('学习记录保存在当前浏览器，暂不跨设备同步。','Learning progress stays in this browser and does not sync across devices.')+'</p>';
}
function emailStatusMarkup(){return '<p id="email-status" class="voice-status" role="status" aria-live="polite">'+esc(emailMessage)+'</p>'+(!emailAvailable?'<button class="secondary" type="button" data-email="refresh">'+bi('重新检查邮箱服务','Check email service again')+'</button>':'')}
function emailFormPage(){
 return back('entry')+'<div class="hero-icon">✉️</div>'+heading('EMAIL SIGN-IN','邮箱验证码登录','Yóuxiāng yànzhèngmǎ dēnglù','Sign in with your email')+'<p>'+bi('填写你的邮箱，我们会发送六位验证码。无需设置密码。','Enter your email to receive a six-digit code. No password needed.')+'</p><form id="emailform"><label class="label" for="email">'+bi('邮箱地址','Email address')+'</label><input type="email" id="email" maxlength="254" autocomplete="email" placeholder="you@example.com" value="'+esc(emailAddress)+'" required '+(emailBusy?'disabled':'')+'><button class="primary" type="submit" '+(emailBusy||!emailAvailable?'disabled':'')+'>'+bi(emailBusy?'正在发送……':'发送验证码',emailBusy?'Sending…':'Send verification code')+'</button></form>'+emailStatusMarkup()+'<p class="note">'+bi('邮箱用于登录验证，由 Brevo 发送验证码邮件。学习记录仍保存在当前浏览器，暂不云端同步。','Your email is used for sign-in verification; Brevo delivers the code. Learning records stay in this browser without cloud sync.')+'</p>'+buttonLink('welcome',bi('先体验课程','Explore lessons first'),'secondary');
}
function emailVerificationPage(){
 const pending=emailPending&&emailExpiresAt>Date.now();
 return back('auth')+'<div class="hero-icon">📬</div>'+heading('CHECK YOUR EMAIL','输入邮箱验证码','Shūrù yóuxiāng yànzhèngmǎ','Enter your email code')+'<p>'+bi(pending?'验证码邮件已提交发送至 '+emailAddress+'，请在10分钟内输入。':'请先申请验证码；过期后可以重新发送。',pending?'A code email has been submitted for delivery to '+emailAddress+'. Enter it within 10 minutes.':'Request a code first. If it expired, send a new one.')+'</p><form id="verify-email-form"><label class="label" for="code">'+bi('六位验证码','Six-digit code')+'</label><input id="code" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="••••••" value="'+esc(emailDigits)+'" required '+(emailBusy?'disabled':'')+'><button class="primary" type="submit" '+(emailBusy||!pending?'disabled':'')+'>'+bi(emailBusy?'正在验证……':'验证并开始学习',emailBusy?'Verifying…':'Verify and start learning')+'</button></form>'+emailStatusMarkup()+'<button class="secondary" type="button" data-email="resend" '+(emailBusy||!emailAddress||!emailAvailable||emailRetryAt>Date.now()?'disabled':'')+'>'+bi('重新发送验证码','Resend code')+'</button><p id="email-countdown" class="small"></p><p class="note">'+bi('没收到？请检查垃圾邮件，确认邮箱没有拼错。重新发送后使用最新邮件中的验证码。','No email yet? Check spam and the address you entered. After resending, use the code from the newest email.')+'</p>';
}
function emailAccountMarkup(){return '<div class="card cream email-account"><p>'+bi(emailUser?'已验证邮箱：'+emailUser:'当前以访客身份体验课程。',emailUser?'Verified email: '+emailUser:'You are exploring as a guest.')+'</p><p class="muted">'+bi('学习记录保存在当前浏览器，不与邮箱账号同步；反馈针对回答文字，不评价发音。','Learning progress stays in this browser and is not synced to your email. Feedback covers your words, not pronunciation.')+'</p>'+(emailUser?'<button class="secondary" type="button" data-email="logout" '+(emailBusy?'disabled':'')+'>'+bi('退出邮箱登录','Sign out')+'</button>':buttonLink('auth',bi('邮箱验证码登录','Sign in with an email code'),'secondary'))+emailStatusMarkup()+'</div>'}
async function emailFetch(path,body){
 const response=await fetch('/api/auth/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json',...(classCode?{'X-Class-Code':classCode}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});
 if(!response.headers.get('content-type')?.includes('application/json'))throw Error('这个网址尚未连接邮箱服务，请使用老师的课堂链接。 This website has no email service. Use your teacher’s classroom link.');
 const data=await response.json();
 if(!response.ok)throw Object.assign(Error([data.error,data.error_en].filter(Boolean).join(' ')||'邮箱服务暂时不可用，请稍后再试。 Email sign-in unavailable. Try again later.'),{code:data.code,retryAfter:data.retryAfter});
 return data;
}
function emailFailure(error){return error.name==='TimeoutError'||error.name==='AbortError'?'连接超时，请稍等一分钟后重新申请，并使用最新验证码。 Connection timed out. Wait one minute, request a new code, and use the newest email.':error instanceof TypeError?'暂时连不上邮箱服务，请检查网络后重试。 Cannot reach the email service. Check your connection and retry.':error.message}
function ensureEmailStatus(){
 if(emailChecked||emailLoading)return;
 if(location.protocol==='file:'||typeof fetch!=='function'){emailChecked=true;emailMessage='请用老师的课堂网址进行邮箱验证。 Use the classroom website for email verification.';return}
 emailLoading=emailFetch('session').then(data=>{
  emailChecked=true;emailAvailable=!!data.available;emailUser=data.authenticated?String(data.email||''):'';
  if(data.pending){emailAddress=data.pending.email;emailPending=true;emailRetryAt=data.pending.retryAt;emailExpiresAt=data.pending.expiresAt}
  if(!emailAvailable)emailMessage='邮箱登录尚未配置好，可以先体验课程。 Email sign-in is not set up yet. You can explore the lessons.';
 }).catch(error=>{emailChecked=true;emailMessage=emailFailure(error)}).finally(()=>{emailLoading=null;if(emailRoute())render()});
}
function updateEmailCountdown(){
 const node=document.querySelector('#email-countdown'),button=document.querySelector('[data-email="resend"]');if(!node||!button)return;
 const seconds=Math.max(0,Math.ceil((emailRetryAt-Date.now())/1000));
 node.textContent=seconds?seconds+' 秒后可重发 / Resend in '+seconds+'s':'';
 button.disabled=emailBusy||!emailAddress||!emailAvailable||seconds>0;
}
async function requestEmailCode(){
 if(emailBusy)return;const field=document.querySelector('#email');if(field)emailAddress=field.value.trim();
 const from=page();emailBusy=true;emailMessage='正在发送验证码…… Sending your code…';render();
 try{const data=await emailFetch('request',{email:emailAddress});emailAddress=data.email;emailPending=true;emailExpiresAt=data.expiresAt;emailRetryAt=data.retryAt;emailDigits='';emailMessage='请查看收件箱，也可以检查垃圾邮件。 Check your inbox and spam folder.';if(page()===from)go('verify')}
 catch(error){emailMessage=emailFailure(error);if(error.retryAfter)emailRetryAt=Date.now()+error.retryAfter*1000;if(error.code==='MAIL_UNAVAILABLE'){emailPending=false;emailDigits='';emailRetryAt=Date.now()+60000}}
 finally{emailBusy=false;if(emailRoute())render()}
}
async function verifyEmailCode(){
 if(emailBusy)return;emailDigits=document.querySelector('#code')?.value.trim()||emailDigits;
 emailBusy=true;emailMessage='正在验证…… Verifying…';render();
 try{const data=await emailFetch('verify',{code:emailDigits});emailUser=data.email;emailPending=false;emailDigits='';emailMessage='邮箱验证成功。 Email verified.';if(page()==='verify')go('home')}
 catch(error){emailMessage=emailFailure(error);if(error.code==='CODE_EXPIRED'||error.code==='CODE_LOCKED')emailPending=false}
 finally{emailBusy=false;if(emailRoute())render()}
}
async function logoutEmail(){if(emailBusy)return;emailBusy=true;render();try{await emailFetch('logout',{});emailUser='';emailMessage='已退出邮箱登录。本机学习记录保留。 Signed out. Learning progress remains on this device.'}catch(error){emailMessage=emailFailure(error)}finally{emailBusy=false;if(emailRoute())render()}}
document.addEventListener('input',event=>{if(event.target.id==='email')emailAddress=event.target.value;if(event.target.id==='code')emailDigits=event.target.value});
document.addEventListener('click',event=>{const button=event.target.closest('[data-email]');if(!button)return;if(button.dataset.email==='resend')requestEmailCode();if(button.dataset.email==='logout')logoutEmail();if(button.dataset.email==='refresh'&&!emailLoading&&!emailBusy){emailChecked=false;emailMessage='正在连接邮箱服务…… Connecting to email service…';render()}});
const renderBeforeEmail=render;
render=function(){
 renderBeforeEmail();
 if(!emailRoute())return;
 const form=document.querySelector('#verify-email-form');if(form)form.onsubmit=event=>{event.preventDefault();verifyEmailCode()};
 updateEmailCountdown();ensureEmailStatus();
};
if(typeof window.setInterval==='function')window.setInterval(updateEmailCountdown,1000);
