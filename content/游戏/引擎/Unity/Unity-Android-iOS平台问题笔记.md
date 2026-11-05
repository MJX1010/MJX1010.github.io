---
title: Unity-Android-iOS平台问题笔记
tags:
  - 游戏
  - Unity
  - Android
  - iOS
description: Unity 出包到 Android/iOS 的常见坑与排查顺序；商店与 SDK 总入口见移动端专题
status: reviewed
confidence: 0.7
visibility: public
last_curated: 2026-10-30
source_count: 6
---

## 结论

- 平台问题按层排查：**引擎 Player Settings → 原生工程（Gradle/Xcode）→ 第三方 SDK → 商店政策**。
- 商店、Firebase、广告、ASC 等**总入口**见 [[移动端接入与平台问题]]；本页只记 Unity 侧高频坑。
- 目标 API、权限、签名、Bitcode/符号化、ATT 等会随商店政策变，结论需对照当前官方文档复核。

## Android 高频

1. **Gradle / AGP / Target SDK**：升级 Target 时同步检查自定义 `mainTemplate.gradle` 与第三方 AAR。
2. **IL2CPP 与架构**：arm64 必选；注意剥离与符号上传（Crash 还原）。
3. **权限与隐私清单**：按需申请；拒不必要权限。
4. **纹理压缩**：优先 ASTC/ETC2 兼容策略，避免巨型未压缩贴图进包。
5. **日志**：`adb logcat` 过滤 `Unity`/`crash`；Debug 与 Release 裁剪差异要单独回归。

## iOS 高频

1. **Xcode 工程后处理**：`PostProcessBuild` 改 Capability、框架、plist 时做成可幂等脚本。
2. **签名与描述文件**：Automatic 与 Manual 混用是常见翻车点；证书入口不进公开笔记。
3. **ATT / IDFA**：广告 SDK 初始化时机与弹窗文案合规。
4. **ATS 与 HTTP**：默认 HTTPS；例外写进 Info.plist 并审计。
5. **符号化**：保留 dSYM 上传到崩溃平台。

## 与 HybridCLR / 热更的交叉

- 过旧底包加新原生能力（如新网络库）需要**强更策略**，不能只靠热更程序集。
- 热更代码通过反射访问「仅新底包存在」的 API 时，要兼容旧底包缺失（详见 [[Unity-热更新与资源配置工程化笔记]]）。

## GeekTime R2（VideoPlayer / 明文流量）

### VideoPlayer（Unity 2019.4 经验）

- Android 播 http 明文地址需清单允许 cleartext（仅调试；正式环境优先 https）。
- 报错先分平台与编码/路径，再查第三方 WebView/播放器插件冲突。

## GeekTime R4（Env / Gradle 升级注意）

### 环境与升级

- 编辑器版本优先 **Unity Hub** 下载，并勾选对应 Android/iOS 模块。
- 2019→2022 常见：`mainTemplate.gradle` 的 `aaptOptions.noCompress` 需纳入 `unityStreamingAssets`；旧 `Assets/Plugins/Android/res` 资源需迁到 AAR / `*.androidlib`。
- 细节环境矩阵见移动端页 R3；本机路径不公开。

## 参考链接

### 官方文档

- [Unity Android](https://docs.unity3d.com/Manual/Android.html)
- [Unity iOS](https://docs.unity3d.com/Manual/iphone.html)

### 补充阅读

- [[移动端接入与平台问题]] · [[Unity-热更新与资源配置工程化笔记]] · [[Unity-知识索引]]