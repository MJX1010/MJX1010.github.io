---
title: UE-内存性能与打包
tags:
  - 游戏
  - Unreal
  - 性能
  - 打包
description: Unreal 内存、UI/渲染优化与多平台打包要点（UE4 经验提炼，迁移 UE5 需复核）
status: reviewed
confidence: 0.8
visibility: public
last_curated: 2026-12-09
source_count: 10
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

- 常见形式：`/路径/包名.对象名`；类资源常带 `_C` 后缀。保留对应引用类型所需的路径组成，并核对运行时加载结果。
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

- `ensureAlwaysMsgf` 用于报告诊断条件；可恢复错误仍需要明确的处理分支。GameplayTag 请求等接口按文档校验合法性后再用。

## 把编辑器可见、Cook 收录和打包加载分开验证

Unreal 工程内能搜索到资源，只证明编辑器可以访问该资产。打包时还需要确认目标平台的 Cook 收录了依赖，Stage 将数据放入交付目录，运行时能用正确的引用类型加载它。

用一个带材质的蓝图作为最小复现。地图中直接放置一个实例，再准备一个只从配置中以软引用加载的实例。硬引用和软引用所需的收录条件可能不同。若打包后找不到配置引用的蓝图，先查 Cook 清单、资产管理规则、插件内容挂载路径和软引用解析结果，确认它是否被收录以及在哪个分块。已知需要运行时实例化时，校验实际加载的是蓝图生成类以及期望的父类型。

| 现象 | 优先核对 |
| --- | --- |
| 编辑器能显示，打包中找不到 | 资源是否参与目标平台 Cook，软引用与资产规则是否完整 |
| 首包可以启动，下载分块后资源仍缺失 | 分块是否挂载，资源路径是否指向正确的插件或内容目录 |
| 类可以加载，但创建实例失败 | 引用是否指向生成类，类型约束和目标平台模块是否可用 |

验收使用已打包构建，不从编辑器调用替代。记录引擎版本、平台、容器配置和分块清单。旧工程遇到的包体上限来自具体引擎、平台或分发渠道。迁移到其他版本时重新核对约束。

## 验证 Shipping 产物时记录可以重建的线索

先在 Development 产物确认地图、插件资源和软引用都能加载。对同一份输入生成 Shipping 产物，再核对打包配置下的差异。若仅 Shipping 出现问题，优先比较目标配置、编译宏、资源配置和本轮日志入口。

保留可关联的产物版本、符号、目标平台、Cook 结果和分块归档信息。举例，编辑器和开发包内都存在一幅地图，而发布包启动后找不到它，应分别验证地图是否参与 Cook、是否归入已安装分块以及运行时读取的路径。分块存在和加载成功要分别取证。

诊断宏的意义也要随目标核对。`check` 系列用于断言故障，`ensure` 系列用于报告可继续处理的条件。可恢复错误的业务控制流应由代码明确表达。

[Epic 的断言用法与各构建配置](https://dev.epicgames.com/documentation/en-us/unreal-engine/asserts-in-unreal-engine)

## 用重复开关和引用路径判断内存滞留

在固定场景完成资源预热和一次基线内存记录。重复打开、关闭同一个窗口十次，等待异步加载与关闭动画结束，再回到相同场景。用相同方式采第二次，并在相同的诊断条件下继续重复。如果对象数稳定或内存到达平台，先检查缓存、资源池容量和常驻资源。仅对比程序启动与第一次进入界面，无法区分一次性初始化和长期滞留。

如果同类窗口对象随每轮上升，先找持有它的引用。排查定时器、委托、Lua 绑定和缓存时，从关闭入口核对取消或解绑是否成对。在本机受控实验中可比较垃圾回收前后的结果，强制回收不适合作为正常关闭逻辑。

UE4 的 `UObject` 应通过框架管理。需要持有对象时让回收系统看见相应强引用，例如由可达对象持有的 `UPROPERTY` 字段。把一个局部原生指针置空并不能释放其他所有者的引用。原生 C++ 值和对象按各自的所有权处理，`TSharedPtr` 不用于接管 `UObject`。升级到 UE5 前按目标版本核对 `TObjectPtr`、弱引用和软引用各自的语义。

## 核对 DataAsset、软引用和实际 Cook 收录

选择一个小关卡作为必需入口，挂一个 DataAsset，再用软引用指向一份可选资源。先确认资产管理器能通过约定的标识发现目标，再确认纳入目标包，最后在包内发起异步加载。软引用建立之后，还要看项目在该版本中的扫描范围、Cook 规则和分块配置。编辑器直接加载成功不足以说明交付的包包含它。

下面是计划校验的最小示例。按已确认的硬依赖和显式根集合检查应该出现的资源。它用于发现配置漏项，Cook 的真实结果仍需从实际产物回读。

```python
def required_assets(roots, hard_refs):
    needed = set()
    pending = list(roots)
    while pending:
        name = pending.pop()
        if name in needed:
            continue
        needed.add(name)
        pending.extend(hard_refs.get(name, ()))
    return needed

hard_refs = {"start_map": ("hero_class",), "hero_class": ("hero_mesh",)}
minimal = required_assets(["start_map"], hard_refs)
assert minimal == {"start_map", "hero_class", "hero_mesh"}

with_optional = required_assets(["start_map", "preview_card"], hard_refs)
assert with_optional - minimal == {"preview_card"}
assert with_optional - {"start_map", "hero_class", "hero_mesh"} == {"preview_card"}
```

关闭使用资源的界面时，先取消本轮回调和定时器，再释放对应的加载句柄。验收时比较进入前、加载中关闭、成功后关闭以及重开。同一资源由两个页面持有时，关闭其中一个页面后，另一个仍应正常使用。

### 用 UMG 回收复用验证资源回落

列表条目重新绑定数据时，要清理旧条目的订阅和临时引用。用少量真实可复用条目测试选中、滚动回收并再次进入。当蓝图、Slate、Lua 都持有引用时，把引用链逐层核对。不能仅凭关闭后进程总内存未立即下降判断泄漏，先比较对象数量以及生命周期是否成对。

## 参考链接

### 官方文档

- [Packaging and Cooking Projects](https://dev.epicgames.com/documentation/unreal-engine/packaging-unreal-engine-projects)
- [Unreal Insights](https://dev.epicgames.com/documentation/unreal-engine/unreal-insights-in-unreal-engine)

### 补充阅读

- [[Unreal-Engine]] · [[Unity-内存与性能优化笔记]]（对照方法论，API 不同）
- [Epic 当前引擎文档：Cook、Stage 与打包流程](https://dev.epicgames.com/documentation/en-us/unreal-engine/packaging-your-project)
- [Unreal 对象指针与引用](https://dev.epicgames.com/documentation/en-us/unreal-engine/object-pointers-in-unreal-engine)
- [Epic Unreal Asset Management](https://dev.epicgames.com/documentation/en-us/unreal-engine/asset-management-in-unreal-engine)
