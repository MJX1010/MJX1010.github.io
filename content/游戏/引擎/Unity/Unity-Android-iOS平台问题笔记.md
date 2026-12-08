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
last_curated: 2026-12-09
source_count: 8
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

## 按构建产物找回原生堆栈

Android 原生崩溃先核对版本、ABI、库名和 Build ID。对同一个 APK 或 AAB，如果崩溃发生在 `libil2cpp.so`，按该构建的符号归档查找匹配库。引擎符号和项目生成的符号来源不同，开启引擎代码剥离时尤其应核对最终库与符号。只选一个相同 Unity 版本的历史归档可能解出无关函数。

以一条脱敏记录练习。保存异常类型、ABI、库名和相对地址，再从该次构建拿到符号，由本地符号化工具核对崩溃帧。仅含公开符号的包可能足够还原函数名，文件和行号还取决于调试信息。对 JNI 崩溃，再检查调用线程、Attach/Detach 和调用对象是否仍有效。中间出现一行 Error 并不足以确认该行是崩溃根因。

可复核的故障记录应能从包的版本定位符号、从符号回到函数，最后在同类设备验证触发条件。报告中的账户、设备标识和非公开堆栈应留在项目受控范围内。

## 从最小本地片源定位移动视频失败

先用可公开使用的短视频做本地片源，把加载、Prepare 完成、首帧显示和播完回调分别记录。再分别让同一片源通过本地文件、项目打包资源以及受控的正常 HTTPS 源运行。每次只改一项，查目标设备的音视频编解码、封装格式、分辨率和音轨，避免将某一旧设备与资源打包方式的故障写成全平台规则。

如果只有通过资源包加载时失败，对比直接引用与包内路径、依赖、构建平台和实际载入的字节。播放 URL 失败时，检查证书、时间与真实访问结果。本地片源正常只能排除部分播放器问题，URL 异常不应通过放宽证书验证处理。验收页面关闭、跳到下一段以及失败重试，确认旧播放器回调和目标纹理已释放。

## 验证 Unity 导出工程与原生依赖使用同一份版本

iOS 导出时先明确 Podfile 与依赖声明的维护者。由现有解析器管理时，从声明更新并比较生成结果和锁文件。构建后脚本为项目补项时，避免同时把整份生成 Podfile 覆盖掉。生成结果含 CocoaPods 工作区时，后续从实际工作区、Scheme 和目标配置构建。检查真实归档及产物中应用和 UnityFramework 的依赖，避免用历史导出目录代替当前验证。

记录不同文件的生命周期。用户文档、应用支持数据、可再下载缓存和临时文件应通过系统 API 查找对应位置。验证更新仍能读取需保留的旧数据，清理缓存后可以恢复，并检查应用目录签名产物属于哪次构建。旧的 PackageApplication 路径不能作为现行 Xcode 的构建依据。

## 从 Unity 导出步骤追溯 iOS 图标和本地化

先在一个只含两种语言和两套图标资源的测试项目复现。把源 Asset Catalog、目标设置和构建后脚本作为输入，分别在全新导出与重复导出检查是否重建同样的目录。脚本应明确只修改指定 iOS 目标，确保后续的 Xcode 构建仍读取同一份资源清单。

下面的练习检查小型 Contents.json 里声明的图标文件是否都落入了输出目录。

```python
def referenced_icons(catalog):
    return {item["filename"] for item in catalog["images"] if item.get("filename")}

def missing_icons(catalog, files):
    return referenced_icons(catalog) - set(files)

catalog = {"images": [{"filename": "primary.png"}, {"filename": "alternate.png"}, {}]}
assert missing_icons(catalog, ["primary.png"]) == {"alternate.png"}
assert not missing_icons(catalog, ["primary.png", "alternate.png"])
```

实际验收还要核对 Build Settings、归档中的资源与应用名称，以及装到测试设备后的显示。检查清单引用通过只覆盖一层，无法证明签名、设备显示或外部分发成功。

## 参考链接

### 官方文档

- [Unity Android](https://docs.unity3d.com/Manual/Android.html)
- [Unity iOS](https://docs.unity3d.com/Manual/iphone.html)

### 补充阅读

- [[移动端接入与平台问题]] · [[Unity-热更新与资源配置工程化笔记]] · [[Unity-知识索引]]
- [Unity 2022.3 Android 符号](https://docs.unity3d.com/2022.3/Documentation/Manual/android-symbols.html)
- [Unity Video Player 手册](https://docs.unity3d.com/2022.3/Documentation/Manual/class-VideoPlayer.html)
