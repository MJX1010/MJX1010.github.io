---
title: UE-内存性能与打包
tags:
  - 游戏
  - Unreal
  - 性能
  - 打包
description: Unreal 内存、UI/渲染优化与多平台打包要点（UE4 经验提炼，迁移 UE5 需复核）
status: draft
confidence: 0.5
visibility: public
last_curated: 2026-10-30
source_count: 7
---

> [!note] 版本说明  
> 打包与优化条目多来自 UE4 多平台构建/资源 Pak 学习稿，**视为历史经验**。UE5 的 IO、Virtual Shadow 等需另查官方指南。

## 性能

- UI：控件树深度、无效刷新、贴图尺寸与图集。
- 内存：资源加载/卸载策略、流送关卡、重复实例。
- 渲染：先看是否 CPU 提交过多或 GPU 带宽；用引擎自带 Insight/Profiler。

## 打包与资源

1. 分平台 Target；Shipping 与 Development 配置分离。
2. Pak / 区块：按关卡或功能切块，缩短首包与更新体积。
3. 符号与崩溃：保留调试符号上传通道（具体平台账号页进 `private/`）。
4. 插件：Shipping 关掉仅编辑器插件。

## UMG 补充

## UMG 与 UI 优化补充

- UMG 负责 HUD/菜单可视化；复杂列表用 ListView/TileView，避免手动实例化海量控件。
- 3D UI、RenderTarget、SceneCapture、UI 材质与动画会放大填充与 RT 成本，需按场景开关。
- Slate 偏编辑器/引擎 UI；运行时游戏 UI 优先 UMG。

## GeekTime R2（打包路径 / DataAsset / 多平台）

### 资源软路径

- 常见形式：`/路径/包名.对象名`；类资源常带 `_C` 后缀。类名段可被忽略，但路径必须稳定。
- 热更与 Pak：按块划分，失败可回滚；具体 CDN/账号不进公开区。

### DataAsset

- 继承 `UDataAsset` 存放可配置引用；可用 ObjectLibrary 弱引用扫目录，再用 StreamableManager 异步加载。

### 多平台构建（UE4.25 经验）

- SDK/NDK/JDK 路径指到正确根目录；指错时构建可能只打开帮助页。
- 模拟器与真机 ABI 差异会导致 so 闪退，先核对架构再查逻辑。
- Level Sequence：场景先隐藏再设播放状态可能不生效；多 Sequence 注意重置。

### 内存

- 依赖 `UPROPERTY` 纳入 GC；组件/Actor 生命周期与野指针是高频坑。

## GeekTime R4（内存命令 / UnLua / 崩溃）

> 经验标 **UE4**；UE5 命令可能变更。

### 内存排查命令

- `Obj list`、`Obj trygc`、`Obj Refs Name=...`；`memReport full` 输出在 `Saved/Profiling/MemReports/`。
- 流程：同场景操作前后各打一份报告对比。

### UnLua 残留

- `local` 绑过 UObject 用完要置空；Delay/Timer 回调结束清 handle；对象可能提前销毁时在析构路径 `Clear`。

### 崩溃边角

- `ensureAlwaysMsgf` 在客户端可能直接终止；优先日志与可恢复错误处理。GameplayTag 请求等接口按文档校验合法性后再用。

## 参考链接

### 官方文档

- [Packaging and Cooking Projects](https://dev.epicgames.com/documentation/unreal-engine/packaging-unreal-engine-projects)
- [Unreal Insights](https://dev.epicgames.com/documentation/unreal-engine/unreal-insights-in-unreal-engine)

### 补充阅读

- [[Unreal-Engine]] · [[Unity-内存与性能优化笔记]]（对照方法论，API 不同）