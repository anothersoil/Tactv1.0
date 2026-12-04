# 手机课堂试用版（2026-12-05）

本版提供安卓 APK 和 iPhone/iPad 桌面网页版应用，不购买应用商店会员、不增加付费服务器。它们继续访问现有 HTTPS 课堂；录音和邮箱仍需联网，仍受腾讯云、Brevo 和 Render 原有额度限制。安装包不包含语音模型。

## 发给学生

### 安卓

构建产物在本地 `deliverables/Tact-Android-v0.7.1.apk`。老师把 APK 文件发给本班学生，学生打开文件安装；系统可能要求允许浏览器或文件管理器安装此来源的应用。无需付费商店账号。

- 需要 Android 8.0 或以上及最新可用的 Android System WebView / Chrome。部分手机的系统安装政策可能阻止直接安装，此时使用原课堂链接。
- 首次录音请求麦克风权限；拒绝后仍可文字回答，也可在系统设置中允许麦克风后重试。
- APK 内含老师提供的完整课堂链接，以便学生打开即可录音。它不含腾讯云或 Brevo 密钥，但持有 APK 的人可以获得本班课堂访问权限；**仅发给本班，不将课堂专用 APK 公开上传 GitHub**。
- 更换服务端 `CLASS_CODE` 后，应重新构建 APK，或让学生在安卓中选择用言宜打开新的完整课堂链接。代码仓库不保存具体课堂凭据。
- APK 是轻量在线客户端，课程页面随服务器更新，通常无需重装。安卓权限和客户端代码改动时需要更新 APK。

### iPhone / iPad

1. 用 Safari 打开老师提供的完整课堂链接 `https://课堂域名/#join=课堂凭据`。
2. 首页或“我的”页面点击 **安装到手机**。
3. 等待“已准备好”，点击 Safari 的 **分享 → 添加到主屏幕**；若出现“作为网页 App 打开”，保持开启。
4. 点击桌面“言宜”图标使用，首次录音允许麦克风访问。

这是一款桌面网页版应用，不是 App Store 下载的原生 iOS 安装包，不需要苹果开发者会员。Safari 与桌面应用可能使用不同存储；启动链接包含本班课堂授权，避免依赖浏览器 Cookie 复制。学习记录和邮箱登录不会保证在两者之间同步。

## 授权与离线行为

安装准备接口只接受同源请求与正确的课堂凭据，设置短期 HttpOnly Cookie。只有此 Cookie 能取得含课堂启动链接的私有 manifest，响应不缓存；Cookie 过期后的 manifest 更新返回拒绝，不以无授权链接覆盖已安装应用。修改课堂凭据使旧安装凭据失效。

桌面应用启动时仍通过原课堂链接逻辑校验。Service Worker 仅缓存图标和断网说明，不缓存课堂 HTML、验证码接口、语音接口、私有 manifest 或录音。断网时显示重新连接入口；联网后重新加载最新课堂。服务器休眠时仍可能需要约一分钟唤醒。

## 安卓构建与签名

在项目目录下，用 Windows PowerShell 执行 `mobile/android/setup-tools.ps1` 下载 Temurin JDK 21、Android 35 平台与 Build Tools 35.0.0，放在忽略提交的 `runtime/android-build`。脚本核对官方公布的校验值。

配置环境变量 `TACT_CLASSROOM_URL` 为老师的完整课堂链接，或者在本机 `runtime/android-classroom.json` 写入 `{"url":"https://课堂域名/#join=课堂凭据"}`。当前客户端限定服务域名为 `tact-classroom.onrender.com`；迁移域名时需同时更新构建校验与 AndroidManifest 链接声明。

执行 `npm run build`，然后 `npm run build:android`。无需 Gradle、Android Studio 或云构建付费服务。

构建首次创建长期签名密钥，存放于 **`runtime/android-signing`**，后续构建复用。请把该目录安全备份；不要发送给学生、提交 Git 或混入 APK。丢失后无法按原签名覆盖安装升级。签名密钥与课堂链接配置均被 `.gitignore` 排除。

输出 APK、SHA-256 校验文件、签名验证报告与给老师的分发说明到 `deliverables/`。`build:android` 会用官方 apksigner 验证产物；APK 不包含本地签名私钥或服务商 API 密钥。建议保留 SHA-256 校验值与发放版本记录。

## 验证范围

- `npm run test:mobile`：安装授权、来源检查、私有 manifest、Cookie 篡改、课堂凭据轮换、静态资源隔离。
- `npm run test:mobile-browser`：390px 手机布局、安装引导、全新独立浏览器环境从 manifest 启动并提交语音请求、失效链接、断网与恢复、仅缓存公开资源。
- 原课程、邮箱 API/浏览器及语音 API/浏览器检查继续适用。自动测试替代邮件投递与云识别，不消耗真实邮件或云语音额度。
- 安卓已编译并验证安装包签名。浏览器自动测试使用 Windows Chrome 模拟手机，不等同于 Android WebView 或 iPhone 真机验收。
- **发给学生前仍需实际安卓和苹果设备各试一次：安装 → 打开 → 允许麦克风 → 录音转文字 → 查看反馈 → 邮箱验证码登录 → 关闭重开。** 若实际机型出现权限或安装问题，保留原网页入口继续试课。

最新网站源码需部署到 Render 后，线上才会显示安装入口；手动部署仍选免费实例和 `classroom-voice-v07` 分支。

开发存储：安卓编译临时文件现在也在项目 runtime/android-build/tmp 下。浏览器测试使用 checks/test-runtime，子进程临时目录随项目所在盘，测试退出时清理其专用浏览器资料目录，不再使用 Windows 默认的 C 盘 Temp。
