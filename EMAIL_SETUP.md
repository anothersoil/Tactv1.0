# 教师配置：真实邮箱验证码

邮箱验证码代码已接入 Brevo HTTPS API。2026-12-04，老师已确认线上真实验证码邮件送达；输入验证码并成功进入学习页的线上验收仍待确认。自动测试使用替代发信函数，不会发送真实邮件。以下配置步骤保留供重新部署使用。学生通过完整课堂链接进入，可以选择邮箱验证码登录，也可以继续以访客身份学习和录音。

## 1. 免费账号与发件邮箱

在 [Brevo](https://www.brevo.com/) 注册账号，选择 Free。按2026-12-04查询的[官方免费额度](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan)，每天可发送300封邮件。先不添加付费套餐或购买额外额度。

进入 **Settings → Senders, Domains, IPs → Senders → Add a sender**：

- From name：`言宜 Tact`
- From email：填写老师自己能收信的邮箱。
- 保存后，去这个邮箱查看 Brevo 的验证邮件，把它的验证码填回 Brevo，完成发件人验证。

这是验证老师的发件地址，不是学生登录验证码。[官方发件人步骤](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email)

没有自有域名时可以先验证已有邮箱。Brevo官方说明，对免费邮箱或未认证域名，会临时使用 `@brevosend.com` 地址替换发件域名；不承诺所有邮箱一定进收件箱。先测试QQ/163和Gmail/Outlook等实际学生使用的邮箱，检查垃圾邮件和延迟。[官方地址替换说明](https://help.brevo.com/hc/en-us/articles/16045394674066-Troubleshooting-Domain-authentication)

如果账号提示交易邮件服务尚未激活，先按Brevo页面要求完成审核或联系其支持；只创建账号不代表已获准发信。

## 2. 创建 API 密钥

进入 **Settings → SMTP & API → API Keys & MCP → Generate API key**，名称可填 `Tact-email`。

若页面有权限设置，选 **Restricted**，仅把 **Transactional email** 设为 **All**，其他资源保持 **None**。该资源当前只有None、Read和All；Read不能发送邮件。[权限说明](https://help.brevo.com/hc/en-us/articles/40158277171474-About-API-key-permissions)

使用普通API密钥，不启用“Create MCP server API key”，也不要使用SMTP密钥。安全保存生成结果，不发到聊天、不放GitHub。密钥仅在创建时完整显示。[官方密钥说明](https://help.brevo.com/hc/en-us/articles/209467485-Create-and-manage-your-API-keys)

## 3. 填到 Render 环境变量

在现有Render服务打开 **Environment → Edit → Add variable**，保留已有语音变量，新增：

| KEY（左边照抄） | VALUE（右边填写） |
| --- | --- |
| `BREVO_API_KEY` | 上一步创建的普通Brevo API密钥 |
| `EMAIL_FROM` | 已在Brevo验证的发件邮箱，必须一致 |
| `AUTH_SESSION_SECRET` | 用Render的Generate按钮生成一串至少32字符的随机值，用来签名登录会话；不是邮箱密码或腾讯云密钥 |

可选 `EMAIL_DAILY_LIMIT` 默认200，范围1–300，限制单个服务器进程每24小时内的发信尝试数。限制是防止误操作的补充措施，服务器重启会重置，不能代替Brevo账号本身的额度和费用设置。

保存后选择 **Save, rebuild, and deploy**，等到Live。若代码未更新，执行 **Manual Deploy → Deploy latest commit**，分支仍为 `classroom-voice-v07`，保持Free实例。AUTH_SESSION_SECRET应保持稳定，更改它会让现有登录会话失效。

应用通过HTTPS发送邮件，不使用SMTP端口；[Render免费实例会限制常用SMTP端口](https://render.com/articles/can-i-send-email-over-smtp-from-render)，无需为此升级付费服务器。

## 4. 实际收信验收

1. 打开老师保存的完整 `https://课堂域名/#join=课堂凭据` 链接。
2. 点击“邮箱验证码登录”，填自己的收件邮箱，点击发送。
3. 收到“言宜 Tact”邮件后，在申请验证码的同一浏览器页面输入邮件里的六位数字。
4. 进入学习页后，在“我的学习设置”确认显示“已验证邮箱”；刷新后应保留登录，退出后应显示访客身份。
5. 再用学生常见的中国大陆/海外邮箱测试到达时间与垃圾邮件情况。

**Live和“邮件已提交发送”都不等于邮件已到达。只有真实收到邮件且验证码通过，才算发信验收完成。**

## 行为、限制与数据

- 验证码由服务器使用安全随机数生成，10分钟有效，单次使用，最多5次输入尝试。固定演示验证码已删除。成功申请新验证码后，旧验证会话失效。
- 同一邮箱至少间隔60秒申请，最多每小时5次；同一来源IP每小时最多60次发信。默认没有启用TRUST_PROXY，平台代理可能使全班共享这个IP限额，适合小范围试用。
- 申请邮件要求完整课堂链接提供的凭据；网页自动携带，学生无需填写。跨站请求和超大请求会被拒绝。
- 验证码的待验证记录和限流计数只在单个服务器进程内存中保留。免费实例休眠/重启后，未完成验证码需重新申请；本版本不适合多实例部署。
- 已验证的登录会话使用HttpOnly、SameSite=Strict Cookie，正式HTTPS部署加Secure，最长24小时；签名密钥不变时可以跨服务器重启。退出登录清除当前浏览器的登录Cookie。
- 这是邮箱所有权验证和短期登录会话，没有用户数据库、教师用户列表或云端学习记录同步。学习记录仍保存在当前浏览器，不按邮箱隔离；共用设备上的学习记录也会共用。
- 本应用不把邮箱、验证码或API密钥写入日志。邮件地址和验证码正文会交给Brevo处理，Brevo的邮件日志、保留时间等遵循其账号设置和服务条款。未自动添加营销联系人，也不发送推广邮件。
- 到达服务商免费上限时可能排队或拒绝发送，收到过期邮件后需要重新申请；不要连续重发。每次用户点击最多调用一次发信API，没有自动重复投递。

## 排错

| 页面提示/现象 | 检查 |
| --- | --- |
| 邮箱登录尚未配置好 | 三项变量是否齐全；AUTH_SESSION_SECRET是否至少32字符；是否重新部署 |
| 请打开完整课堂链接 | 使用老师最初分享的带 `#join=` 的完整链接 |
| 邮件暂时发送失败 | API密钥类型/权限/有效期、已验证的EMAIL_FROM、交易邮件账号是否激活、Brevo是否要求确认服务器IP |
| 已提交发送但收不到 | 收件地址拼写、垃圾邮件、Brevo交易邮件记录、账号免费额度、发件人状态 |
| 验证码已过期/会话失效 | 在原浏览器重新发送；不要使用旧邮件里的验证码 |

截图求助时只展示变量名称和错误提示，隐藏所有密钥、Cookie和验证码。

## 开发检查

- `npm run test:email`：真实服务器生成/验证随机验证码，使用替代邮件投递；检查有效期、重发、次数限制、Cookie、签名篡改、并发、额度和服务商报错。
- `npm run test:email-browser`：Windows Chrome端到端操作登录页面，检查刷新、错误码、过期、重发、退出和移动布局；不发送真实邮件。
- Docker云版构建会运行邮件API测试。自动测试结果不能替代老师账号的真实收信验收。
