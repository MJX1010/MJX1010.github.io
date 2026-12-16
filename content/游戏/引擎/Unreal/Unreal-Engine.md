---
title: Unreal-Engine
tags:
  - 游戏
  - Unreal
  - UE4
  - UE5
description: Unreal 学习与工程化总览；C++/打包/性能细节见子页。历史笔记以 UE4 为主，请对照当前引擎版本复核
status: reviewed
confidence: 0.65
visibility: public
last_curated: 2026-12-09
source_count: 9
---

## 结论

- 本库 Unreal 素材**多数整理自 UE4 实践**；迁到 UE5 时，宏、构建图、UI（UMG）与打包流程需按官方升级指南复核。未逐条在 UE5 验证的条目 `confidence` 不超过 0.65。
- 入门顺序建议：**模块与反射宏 → 垃圾回收与 UObject 生命周期 → UMG → 打包与符号 → 性能**。
- 子专题：[[UE-C++与蓝图]] · [[UE-内存性能与打包]]

## 引擎侧能力地图

| 领域 | 要点 |
|------|------|
| C++ | `UCLASS/UPROPERTY/UFUNCTION`、委托、与蓝图交互边界 |
| 内存/GC | UObject 根引用、非 UObject 裸指针风险 |
| UI | UMG 为主；Slate 偏工具与引擎 UI |
| 脚本 | UnLua 等为项目选型，不是引擎必选项 |
| 打包 | 多平台 Target、Pak、符号与崩溃收集 |

## 实践原则

1. 游戏玩法数据优先 `UPROPERTY`，避免「蓝图可见但 C++ 侧悬挂」的裸指针。
2. 热路径少用频繁的 `NewObject`/`SpawnActor` 抖动；对象池按项目需要引入。
3. 打包前固定：配置 Shipping、剥离、压缩、必要的 Runtime 插件列表。
4. 公司项目页、内网崩溃台、证书与店铺后台 → `private/`。

## GeekTime R3（UE4 编辑器操作摘要）

> 经验来自 **UE4** 手稿；UE5 快捷键/面板可能不同，迁移时对照官方。

### 视口与选择

- 多选：`Ctrl`/`Shift`；框选：`Ctrl+Alt` 拖拽。
- 透视：左键拖前后+旋转、右键旋转、左右键同时上下移；`F` 聚焦；`Alt+左/中/右` 绕轴心翻滚/平移/缩放（Maya 风格）。
- 右键 + WASD 飞行；`Q`/`E` 升降等（以当前编辑器绑定为准）。

### Play / Launch / Package

- **Play（PIE/SIE）**：快迭代；C++ 热更编译可同步；可不 Cook；可 Keep Simulation Changes。
- **Launch**：面向真机时会 Cook→安装→运行；关注 Project Launcher 步骤链。
- **Package**：区分 Shipping / Development / DebugGame；平台参数在项目设置。
- 高级流水线可用 UnrealFrontend（独立工具）。

### 其他

- 光照「未构建」预览阴影 ≠ 最终；Rebuild Lighting 或改可移动光源。
- 材质节点：`V+LMB` 颜色、`1+LMB` 常量等快捷创建（版本差异以文档为准）。
- Content 文件夹颜色可经 EditorPerProjectUserSettings 同步到版本库（团队约定时）。

## GeekTime R4（术语 / 模块依赖 / 碰撞）

### 视口模式（术语）

- 带光照 / 不带光照 / 线框 / 细节光照 / 仅光照：用于区分材质问题与光照问题。

### 模块依赖

- `PublicDependencyModuleNames` vs `PrivateDependencyModuleNames`：影响头文件可见性与传递依赖；链接失败常见「无法解析的外部符号」= 缺 Dependency。
- 游戏主模块行为偶有特殊，插件模块更严格；预编译模块时 Private 依赖不可在 Public 头里用。

### 碰撞通道

- 编辑器正常、真机掉穿：检查胶囊体/自定义 Object Type 是否与 Project Settings 碰撞矩阵一致；自定义通道名要在资源与代码两侧统一。

## 把 Editor 验证和目标包验收串起来

打开已有项目时先核对项目绑定的引擎版本、插件模块和实际构建宿主。对于远程构建，把发起机器、实际编译节点和最终设备分别记录。路径和 SDK 工具以执行当时实际可见的环境为准。遇到缺少模块或目标时，检查构建描述、目标类型及适用平台，再核对外部依赖，避免先在旧缓存上叠加配置。

用一个小地图完成编辑器准备、Cook、暂存、打包和装到目标设备的回读。分别记录内容是否被收录、程序能否启动和业务入口能否运行。游戏配置、测试配置和正式签名的验证也要独立记录。Editor 的 Play In Editor 或 Standalone 适合验证交互，不能替代已烘焙产物的启动和资源加载验收。

## 参考链接

### 官方文档

- [Unreal Engine Documentation](https://dev.epicgames.com/documentation/unreal-engine/)
- [Programming and Scripting](https://dev.epicgames.com/documentation/unreal-engine/programming-and-scripting-in-unreal-engine)

### 补充阅读

- [[UE-C++与蓝图]] · [[UE-内存性能与打包]] · [[其他引擎]]
- [Epic Unreal 项目打包](https://dev.epicgames.com/documentation/en-us/unreal-engine/packaging-your-project)
