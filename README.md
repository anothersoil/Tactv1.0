# 言宜 Tact V0.6

面向中文学习者的情境练习软件：5个主题、15节课，每课包含听力理解、三轮对话、针对原句的反馈与有声完成页。

## 使用完整 Windows 版本

下载 [V0.6 完整 Windows 应用包](https://github.com/anothersoil/Tactv1.0/releases/download/v0.6.0/Tact-v06-Windows-x64.zip)，完整解压后双击“启动言宜.cmd”。首次录音请允许麦克风权限。完整包附带 Node 和中文识别模型，无需配置 API Key。

语音在本机识别，转写文字可以修改后再提交。反馈分析表达内容，不评估发音或口音。结束后可运行“关闭言宜服务.cmd”。

## 从源码运行

需要 Windows x64、Node.js 24 和 npm。

1. 执行 `npm ci --ignore-scripts`。
2. 从[官方语音模型发布页](https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2)下载模型，解压到 `models/`，保留包内目录名称。
3. 确认 `models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17/` 下有 `model.int8.onnx` 和 `tokens.txt`。
4. 执行 `npm start`，打开 http://127.0.0.1:8766 。

模型 SHA256：`C71F0CE00BEC95B07744E116345E33D8CBBE08CEF896382CF907BF4B51A2CD51`。
tokens.txt SHA256：`F449EB28DC567533D7FA59BE34E2ABCA8784F771850C78A47FB731A31429A1DC`。

源码仓库不包含模型、运行程序和 node_modules；这些文件包含在完整应用包中。源码中的“使用说明.txt”主要描述完整应用包。

## 网页与语音

直接打开 index.html 可使用文字练习和内置朗读。部署到 GitHub Pages 可提供静态网页，但不会运行 server.cjs；本地离线识别仅在 Windows 启动版可用。静态页面的语音输入依赖浏览器听写或输入法听写。

## 维护与检查

- `source/practice.js`：课程任务、引导、参考说法和逐轮要求。
- `source/revision.js`：对话、反馈和完成页面。
- `source/voice.js`：录音、转写、取消与错误提示。
- `server.cjs`：仅监听本机回环地址的语音服务。
- `npm run build`：重新生成 index.html。
- `npm test`：检查15节课、30个选择题分支和45轮反馈。
- `node source/browser-test.cjs`：使用隔离Chrome和测试音频验证完整录音与作答流程，需要安装Chrome和语音依赖。

反馈使用课程专用规则，并非通用大模型评分；对未识别的表达会提示“暂未明确识别到”。

## V0.6 更新

删除重复拼音开关、“换个情境听”板块和内部字母课号；重写错误答案解释；统一三轮聊天气泡、明确每轮目标；提供原句证据、缺失信息、原因和改写示例；增加中文本地语音输入及每课有声祝贺页。

语音组件：[sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)；模型许可请参见下载包内LICENSE及其原始来源。
