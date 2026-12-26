---
title: Unity 内存与性能优化笔记
tags:
  - Unity
  - 性能优化
  - 内存
  - 移动端
status: reviewed
confidence: 0.7
visibility: public
last_curated: 2026-12-09
source_count: 42
---

## 结论

- Unity 移动端内存主要分三块：资源内存、引擎模块内存、托管堆内存；优化时不要只盯 `GC Alloc` 或 Mono。
- 大多数项目的内存压力来自资源，尤其是 Texture、Mesh、AnimationClip、AudioClip、Material、Shader、Font、Text Asset。
- 判断内存泄漏不能只看“一次进出场景后没有完全回落”，需要做同场景多轮对比、跨场景资源对比和平台内存趋势验证。
- AssetBundle 的问题通常不是“加载失败”，而是 WebStream / SerializedFile / Bundle 对象 / 已加载资源 / 实例化对象的生命周期没有拆清楚。
- 性能优化要形成闭环：确定设备与路径、采集基线、定位类型、修改方案、复测数据、沉淀规则。

## 资料收敛说明

- 本页已将原先 `11` 条参考链接压缩为 `2` 条核心引用，重复导航页、同类 API 细节页和低信噪比补充资料不再逐条公开保留。
- 正文已优先沉淀选型标准、排查流程、风险边界和常用工具定位，后续新增资料应继续转成正文结论，而不是直接堆叠链接。
- 文末只保留官方文档、代表性开源项目和少量仍值得回看的补充阅读。

## 适用场景

- Android / iOS 包体或运行时内存过高。
- 场景切换后内存没有下降，或者多次切换后持续增长。
- 游戏长时间运行后出现卡顿、闪退、OOM 或系统杀进程。
- Profiler 中出现频繁 GC、加载尖峰、UI 重建或渲染压力。
- 需要做版本发布前的性能巡检和资源审计。

## 指标口径

- `Reserved Total`：Unity 已向系统申请的总内存，通常大于 `Used Total`，不一定会立刻还给系统。
- `Used Total`：Unity 当前实际使用的内存，更适合判断引擎内存和资源内存是否持续增长。
- `Reserved GFX`：重点关注纹理和网格资源，通常要从压缩格式、顶点数据、资源冗余和资源泄漏排查。
- `ManagedHeap.UsedSize`：逻辑代码申请的托管堆内存，过大通常意味着配置表、容器、字符串、临时对象或缓存策略需要优化。
- `PSS / Instruments`：平台侧口径包含系统缓存、驱动、第三方库等，不应和 Unity Profiler 做一一对应，只适合看趋势。

## 排查流程

1. 固定测试条件：设备、系统版本、Unity 版本、资源包版本、画质档位、网络状态、操作路径。
2. 采集基线：首包启动、主界面、核心战斗、切场景、长时间挂机、反复打开高频 UI。
3. 粗分问题类型：先判断是资源、AssetBundle、托管堆、渲染、UI、第三方插件还是平台侧内存。
4. 做快照对比：同一场景不同时刻对比，或主城/战斗等不同场景对比，找“不该共同存在”的资源。
5. 对 GPU 渲染瓶颈和移动端抓帧问题，可引入 `SnapDragonProfilerCLI` 这类无头工具链，把高通设备帧捕获、离线分析、HTTP 服务和 WebUI 浏览串成可重复流程，避免只靠本地手工点界面抓数据。
6. 查生命周期：确认资源是预加载、常驻缓存、对象池保留，还是被静态变量、容器、事件、单例错误持有。
7. 修复后复测：必须用同一路径重新采样，比较峰值、回落值、增长趋势、GC 频率和帧耗时。

## 高频问题

### 资源内存

- 纹理通常是移动端最大内存来源，一张 `2048x2048` 非压缩纹理可能直接消耗十几 MB。
- 纹理分辨率影响内存和加载时间，`1024x1024` 相对 `512x512` 通常是 4 倍像素量，不能只凭肉眼提升决定尺寸。
- 非压缩格式如 `RGBA32`、`ARGB32`、`RGB24` 显示效果好，但内存占用大；应优先用硬件支持的压缩格式。
- Android 低端兼容常见 ETC1，但 ETC1 不支持 Alpha；可以拆 RGB 与 Alpha，或在中高端设备使用 ETC2 / ASTC。
- UI Sprite 一般不需要 Mipmap；开启后内存大约增加 1/3，且对 UI 渲染收益有限。
- `Read/Write Enabled` 只在确实需要 CPU 读写纹理时开启，否则可能让纹理内存翻倍。
- Mesh 需要检查无用的 Normal、Color、Tangent；这些顶点属性会增加文件体积和内存，并可能在合批时放大影响。

### AssetBundle / 资源生命周期

- 通过 `new WWW` 或 `CreateFromMemory` 加载 Bundle 时，容易产生较大的 `WebStream`；通过缓存或文件方式加载通常产生较小的 `SerializedFile`。
- `CreateFromFile` / `LoadFromCacheOrDownload` 更省常驻 WebStream，但可能引入磁盘 IO、文件句柄和 `PersistentManager.Remapper` 增长问题。
- `AssetBundle.Unload(false)` 只卸载 Bundle 对象，已加载资源仍留在内存；如果之后重新加载同一资源，可能出现冗余资源。
- `AssetBundle.Unload(true)` 会连同已加载资源一起卸载，但容易导致仍被场景对象引用的资源丢失，不适合作为常规粗暴清理手段。
- `Resources.UnloadUnusedAssets()` 可以清理未引用资源，但 CPU 开销大，不建议在战斗或高频交互中直接调用。
- 被静态变量、缓存容器、单例、对象池、事件订阅引用的资源，不会因为 `UnloadUnusedAssets()` 自动释放。

### 泄漏与冗余

- 进出场景后内存没有完全回落不一定是泄漏，可能是资源常驻、Mono 堆只升不降、系统缓存、驱动缓存或平台统计口径差异。
- 更可靠的判断方式是多次在同一场景之间来回切换：如果 Unity 内存或平台 PSS 持续单调增长，才需要重点怀疑泄漏。
- 资源泄漏常见原因是资源被放进容器、缓存、静态字段或对象池，但场景切换时没有 `Remove`、`Clear` 或释放引用。
- 冗余资源常见于同一资源被打入多个 Bundle，或运行时修改 `Renderer.material` 导致 Material 实例化。
- 对 Material 变体需求固定的情况，优先制作有限数量的 Material 并切换引用，避免运行时批量产生 `(Instance)` 材质。
- 资源冗余可以按“同一资源数量峰值 > 1”“不该跨场景共同出现”“Bundle 依赖重复打包”三个方向排查。

### GC 与托管分配

- 不要在 `Update`、战斗循环、滚动列表刷新、输入处理等高频路径中持续 `new` Class / Container / Array。
- 即使每帧只分配很少对象，长时间运行也会推高 GC 频率和 Mono 堆峰值。
- 大配置表一次性加载会快速推高 Mono 堆；如果首进游戏 Mono 很高，优先检查配置表是否可拆分、压缩或按需加载。
- 日志输出本身可能造成 CPU 和堆内存开销，线上包应严格控制日志级别、拼接字符串和调用路径。
- 字符串拼接、装箱、闭包、LINQ、临时 List/Dictionary、协程对象、频繁委托创建都需要结合 Profiler 调用栈确认。
- 优先用对象池、容器复用、`StringBuilder`、预分配容量、减少临时 lambda 和按需加载降低分配。

### 动画、粒子与材质

- Animator 对骨骼动画应尽量开启 `Optimize Game Objects`，减少不必要的 Transform 层级更新；UI Animator 不适用该优化项。
- 动画片段中的 Scale 曲线、过高浮点精度会增加内存，若表现无明显收益，应压缩精度或移除无效曲线。
- 材质切换 Shader 后可能残留无用纹理采样，需要清理不再使用的贴图引用，避免被带进包或运行时占用内存。
- 粒子系统要限制粒子数上限和粒子贴图尺寸；多数普通特效不应默认使用大图和过高粒子上限。
- 纯色纹理可以用 Shader 参数替代，不需要专门占用一张纹理资源。

## 优化决策

- **优先级一：资源审计**。先查大图、非压缩图、UI Mipmap、Read/Write、Mesh 冗余属性、重复资源、未引用资源。
- **优先级二：场景回落**。反复切主城/战斗/副本，确认资源是否按预期释放，重点看共同资源和生命周期异常资源。
- **优先级三：加载路径**。拆清 AssetBundle 加载方式、卸载方式、依赖关系、缓存策略和大资源初始化时机。
- **优先级四：托管分配**。重点清理高频函数分配、大配置表、日志、字符串、临时容器和 UI 刷新路径。
- **优先级五：表现权衡**。对纹理尺寸、动画精度、粒子数、网格面数做平台分档，而不是全平台使用同一套高规格资源。

## 发布前检查清单

- 关键场景是否有性能基线数据。
- 同一路径复测是否至少覆盖 3-5 轮场景切换。
- 纹理是否按平台使用合适压缩格式和合理分辨率。
- UI Sprite 是否误开 Mipmap。
- `Read/Write Enabled` 是否只在确实需要 CPU 读写时开启。
- Mesh 是否存在无用 Normal、Color、Tangent 或过高面片数。
- 大图、重复图、纯色图、无用纹理采样、未引用资源是否已清理。
- Bundle 是否有明确依赖关系、引用计数、卸载策略和缓存策略。
- `Unload(false)` 后是否可能重新加载同一资源造成冗余。
- `UnloadUnusedAssets()` 是否只在可接受卡顿的时机调用。
- 战斗和主界面是否存在持续 GC Alloc。
- UI 高频刷新区域是否已拆 Canvas 或做列表复用。
- 线上崩溃、OOM、ANR 是否能关联到具体版本和资源包。

## 笔记沉淀方式

- 官方文档和课程链接只放在“参考链接”，正文记录自己验证过的规则、流程和项目经验。
- 同一类问题优先合并到本笔记，例如纹理、AssetBundle、GC、移动端内存。
- 如果某个子主题超过一屏，可以拆成独立笔记，例如 `Unity 纹理压缩策略`、`Unity AssetBundle 卸载机制`。
- 本笔记已用 `scripts/fetch_link_content.py` 抓取参考链接正文并缓存到 `private/link_cache/`，缓存不会发布到站点。


### 渲染优化

- [Justin-sky/Nice-Lua: 基于xlua的MVVM框架，支持Addressables, 统一渲染管线等Unity新特性](https://github.com/Justin-sky/Nice-Lua)
- [Unity3d | 关于RenderTexture/Texture/2d/3d的创建、赋值、保存 - 知乎](https://zhuanlan.zhihu.com/p/110050200) · [RenderTexture API](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/RenderTexture.html)
- [解决Unity3D中RenderTexture转存png文件，颜色变暗的问题_unity3d rendertexture-CSDN博客](https://blog.csdn.net/hakukou/article/details/123247360)
- [线渲染器 (Line Renderer) - Unity 手册](https://docs.unity3d.com/cn/2019.1/Manual/class-LineRenderer.html)
- [Unity SortingLayer和Layer区别、相机、渲染顺序和射线检测 - 掘金](https://juejin.cn/post/6844904121753927693)
- [Unity3d中渲染到RenderTexture的原理，几种方式以及一些问题_unity 将3d 角色渲染到render texture上-CSDN博客](https://blog.csdn.net/leonwei/article/details/54972653)
- [UE4 Shader编译以及变种实现 - UWA问答 | 博客 | 游戏及VR应用性能优化记录分享 | 侑虎科技](https://blog.uwa4d.com/archives/USparkle_UE4Shader.html)

### Profiler 与性能分析

- [优化性能和质量 | Unity 的性能分析工具](https://unity.com/cn/features/profiling)
- [Memory Breakdowns | Memory Profiler | 0.7.1-preview.1](https://docs.unity3d.com/Packages/com.unity.memoryprofiler@0.7/manual/memory-breakdowns.html)
- [Unity 官方 Editor Iteration Profiler 项目与采集说明](https://github.com/Unity-Technologies/com.unity.editoriterationprofiler)
- [Unity-Technologies/com.unity.editoriterationprofiler: Assists in capturing frames from the Profiler of Domain Reloads...](https://github.com/Unity-Technologies/com.unity.editoriterationprofiler)
- [Cysharp/MemoryPack: Zero encoding extreme performance binary serializer for C# and Unity.](https://github.com/Cysharp/MemoryPack)
- [一文读懂Unity性能分析工具：MemoryProfiler，教你轻松分析项目性能瓶颈_unity memory profiler-CSDN博客](https://blog.csdn.net/qq_42437783/article/details/137157059)

### GC 与内存管理

- [Unity - Scripting API: Scripting.GarbageCollector.GCMode](https://docs.unity3d.com/2019.4/Documentation/ScriptReference/Scripting.GarbageCollector.GCMode.html)
- [Using custom Editor tools - Unity Manual](https://docs.unity3d.com/es/2019.4/Manual/UsingCustomEditorTools.html)
- [关于Unity内存优化，你可能遇到这些问题 - UWA问答 | 博客 | 游戏及VR应用性能优化记录分享 | 侑虎科技](https://blog.uwa4d.com/archives/QA_Memory-1.html)
- [Unity3D研究院编辑器之脚本获取资源内存和硬盘大小（二十五） | 雨松MOMO程序研究院](https://www.xuanyusong.com/archives/4263)
- [【笔记】Unity内存分配和回收的底层原理 - 知乎](https://zhuanlan.zhihu.com/p/381859536) · [Unity 垃圾回收实践](https://docs.unity3d.com/2022.3/Documentation/Manual/performance-garbage-collection-best-practices.html)
- [Unity 教程《从零开始构建杀戮尖塔》第 1 期](https://www.bilibili.com/video/BV1k9JtzUEfF/)
- [Cysharp/NativeMemoryArray: Utilized native-memory backed array for .NET and Unity - over the 2GB limitation and suppo...](https://github.com/Cysharp/NativeMemoryArray)
- [focus-creative-games/hybridclr: HybridCLR是一个特性完整、零成本、高性能、低内存的Unity全平台原生c#热更新解决方案。 HybridCLR is a fully featured, zero...](https://github.com/focus-creative-games/hybridclr)

### 加载与资源优化

- [你应该知道的AssetBundle管理机制 - UWA问答 | 博客 | 游戏及VR应用性能优化记录分享 | 侑虎科技](https://blog.uwa4d.com/archives/ABTheory.html)

### 其他参考

- [Unity手游实战：逻辑与表现分离以及实战ECS架构和优化 - UWA问答 | 博客 | 游戏及VR应用性能优化记录分享 | 侑虎科技](https://blog.uwa4d.com/archives/USparkle_ECS2.html)
- [Unity ECS 架构与交通模拟的实现 - UWA问答 | 博客 | 游戏及VR应用性能优化记录分享 | 侑虎科技](https://blog.uwa4d.com/archives/Usparkle_ECS.html)
- [Unity3d中的细节优化 第一篇 - 知乎](https://zhuanlan.zhihu.com/p/101430350) · [Unity 编程与架构优化](https://unity.com/how-to/advanced-programming-and-code-architecture)
- [【Unity】引擎编译时间优化 - 知乎](https://zhuanlan.zhihu.com/p/601065788) · [Unity 程序集定义与编译范围](https://docs.unity3d.com/2022.3/Documentation/Manual/ScriptCompilationAssemblyDefinitionFiles.html)
- [使用静态织入技术（Fody）简化和优化你的Unity代码 - 知乎](https://zhuanlan.zhihu.com/p/667866773) · [Fody 织入工具](https://github.com/Fody/Fody)
- [Unity性能优化分析思路 - UWA问答 | 博客 | 游戏及VR应用性能优化记录分享 | 侑虎科技](https://blog.uwa4d.com/archives/TechSharing_294.html)
- [《Unity性能优化》-- 5. 性能优化实战 | 不特别周のBlog](https://1024114.xyz/posts/4a5d44c0/)
- [Unity JSON性能对比(LitJson、NewtonsoftJson、SimpleJSON) - 锤子猫 - 博客园](https://www.cnblogs.com/moegarn/p/15655979.html)
- [c# - Unity JSON性能对比(LitJson、NewtonsoftJson、SimpleJSON) - 冰封百度的学习笔记 - SegmentFault 思否](https://segmentfault.com/a/1190000019731298)
- [UPR - Unity专业性能优化工具](https://upr.unity.cn/instructions/test-automation)
- [Unity着色器编译全流程与优化指南_着色器编译技术-CSDN博客](https://blog.csdn.net/qq_33060405/article/details/136463570)

## GeekTime 精读补充（内存/协程/依赖）

### 托管 vs Native（实践摘要）

- 分清 **Managed（C# 堆 / GC）** 与 **Native（引擎侧资源、图形、物理）**；Profiler 两条线都要看。
- 减少 GC：少在热路径 
ew、少装箱、字符串拼接改复用；列表复用 Clear 而非反复分配。
- Native：纹理/网格/AudioClip 生命周期与卸载；重复引用同一资源时避免「各加载一份」。
- DOTS/ECS 适合「数据局部性」场景，不是所有玩法都该上；先有测量再迁。

### 协程成本

- 启动协程有固定分配 + 局部变量捕获；嵌套协程便于读但更费跟踪对象。
- 尽量合并步骤、减少 yield 次数；能用事件/异步任务表达的长等待别堆协程。
- CPU 痕迹常出现在启动点与 DelayedCallManager 两处，查卡顿时两边都看。

### 预制体依赖

- 预制体上「临时拖一个图/字体占位」会变成加载依赖；动态资源用 ID/地址关联，占位清空。
- 编码侧：避免在 Update 里拿组件、反复 GetComponent；API 选择对照官方移动优化手册。

## GeekTime R2（Crash / 基础性能习惯）

### Crash 排查顺序

1. 先看是否 **Shader 平台变体/编译** 相关；能改 Shader 就先改。
2. 动画、粒子等多线程模块异常：对照堆栈搜官方论坛 / Issue Tracker，并查后续 Patch 的 Fixed 列表。
3. 不要一上来猜业务逻辑；原生崩溃优先符号与复现机型。

### 基础侧习惯（摘自 Base 手稿）

- 热路径少用反复 `string` 拼接，改 `StringBuilder` 或复用缓冲。
- 暂不用的对象优先失活而非立刻 `Destroy`（视对象池策略而定）。
- 迁移工程时注意 Assets 与 Library；AssetBundle 要有明确卸载策略。

## GeekTime R3（优化清单压缩）

> 摘自本地手稿「Unity 优化」长文压缩；旧机型数字与 Unity 版本需复核。confidence 建议按条目单独验证。

### 帧率与电源

- 先用 Profiler 看瓶颈再改；不要无目标地「关 VSync 冲 FPS」。
- `Quality` 里 VSync 与 `Application.targetFrameRate` 联动：目标帧率要匹配品类与散热（待机可大幅降帧省电）。
- 调低 `Fixed Timestep` 频率可减物理 tick；热路径少写空转 `Update`/`LateUpdate`/`FixedUpdate`，优先事件/委托。

### 资源与 DrawCall

- 不透明贴图优先平台兼容压缩（Android 侧长期以 ETC/ETC2/ASTC 思路选型；透明通道单独评估 RGBA16/32 或拆通道）。
- UI 图集控制尺寸与合图策略；Mipmap 对 3D 有益、对纯 UI 常浪费内存。
- 同材质/同 Shader 才利于合批；相近物体可考虑 mesh/材质合并，**远处物体强行合贴图可能更差**。
- 静态物体打 Static；相机远裁剪与按 Layer 设不同可视距离；Important 像素光数量严控。
- 粒子：控同屏数量、少开碰撞、小粒子可去掉无用 Alpha；长音频用压缩格式，短音效用未压缩按需。

### 角色 / 场景经验阈值（历史移动端，需按项目重标）

- 角色面数/骨骼/材质数设上限；静态物去掉无用 Animation 组件；尽量不用 MeshCollider，改用代理碰撞体。
- 遮挡剔除与视锥剔除是减 DC 的主路径；DC 目标随平台代际变化，以本机 Profiler 为准。

### 减少 GC（原则）

- 热路径避免频繁装箱、字符串拼接、临时 List/数组分配；对象池与事件解耦优先于 `SendMessage`。

## 从一次可重复的卡顿定位分配来源

先固定设备、画质、场景和动作。用实际目标设备采集样本，记录预热后的帧时间中位数与第 95 百分位。第 95 百分位说明约 95% 的样本帧用时不超过该值，便于发现平均值掩盖的长帧。

1. 先看 CPU Timeline，找持续占用主线程的样本及长帧出现的时段。再根据线程等待和 GPU 信息判断排查方向。
2. 若长帧伴随托管分配或 GC，展开 `GC.Alloc` 相关调用。先确认分配频率与大小，再判断是枚举、格式化、装箱、闭包或资源生命周期。
3. 每轮只改变一个热点。用同一动作复测第 95 百分位、分配量和峰值内存。需要识别来源时再开启更重的采样选项，性能对比用一致的采集设置。
4. 区分托管堆、引擎原生内存和平台进程指标。托管分配少并不代表纹理、网格、音频和图形侧资源用量低。

### 修正几条容易误用的经验

`"Hello" + "world"` 这样的常量表达式可在编译期合并。实际要排查的是每帧根据变化数据生成字符串，以及多段运行时拼接造成的中间分配。少量拼接可直接使用清晰的表达式。只有高频、多段、可复用缓冲的情形才值得评估 `StringBuilder`。

值类型描述复制和表示语义。结构体可以作为引用对象的字段、数组元素或被捕获的状态存储，装箱时会成为对象。GC 压力也受集合实现、闭包捕获与委托复用影响。把所有类型改成结构体或禁止 LINQ 都无法替代采样。

例如列表每帧为 50 个条目格式化时间，先把显示更新限制到数据实际变化时，再改格式化方式。若分配减少而长帧无改善，应继续检查布局重建、资源上传或其他热点。

## 对照协程的启动、恢复和取消时机

在空场景建一个脚本，调用 StartCoroutine 后立即写一条调用方日志，协程在第一次 yield 前后各写一条。可观察到启动阶段执行到第一次让出后，调用方会继续。确实需要等待子协程完成的调用者，应在适用的协程中明确等待。协程适合分帧工作，但其主体通常仍在 Unity 主线程，不能把阻塞 I/O 写法直接放进去。

用窗口打开、窗口关闭、回池重用三种路径核对停止行为。GameObject 失活和只禁用 MonoBehaviour 的表现不同，若这两条路径都应取消工作，所有者应显式停止并验证回调不会跨轮次执行。Profiler 中把第一次 yield 之前的调用和后来主循环中恢复的开销分别看，再比较一次性任务与高频每帧任务的分配。

图形优化做同条件对照。先选一个帧与固定的相机路线，用 Frame Debugger 检查材质、Shader Pass、遮罩与排序。再分别切换一个候选选项，比较主线程、渲染线程、GPU 耗时和内存。合批数下降不保证整体加快。预制体上的直接资源引用也会影响加载依赖，优先核对实际包依赖和卸载结果。

## 先分清字节口径，再验证加载与释放

在相同平台用同一场景做四次快照，分别在预热结束、首次打开、关闭后空闲、第二次关闭后采集。区分托管对象、引擎对象、插件分配和图形资源。应用进程的 RSS 或 PSS 与 Profiler 中的某一分类口径不同。只看进程总量不能直接知道哪个引用仍持有对象。释放后仍应允许分配器缓存或资源池保持稳定容量，再用多轮趋势与引用链确认是否滞留。

可读纹理的 CPU 原始数据和显存分配要分别核对。一个用 Unity 2019.4.40f1 实跑的 RGBA32 例子，256 × 256 完整 Mipmap 链为 349524 字节，8 × 4 为 172 字节。具体目标的纹理压缩、对齐、上传时机和图形后端都会改变实际内存表现。对不同设备测量时保留同样的相机路线、进口设置、平台覆盖设置和质量档位。

AssetBundle 应核对依赖是否实际载入。加载者记录资源和依赖 Bundle 的所有者，释放时再按顺序处理。可复现用例至少包含两个界面共用同一纹理、关闭其中之一、关闭最后一个并重开。让测试同时看图面是否丢失和引用是否能释放。

## 参考链接

> 以下链接仅保留正文仍需回看的核心资料入口。

### 补充阅读

- [Unity性能优化大合集，All In One - UWA](https://blog.uwa4d.com/archives/allinone.html)
- [Unity移动端游戏性能优化简谱 - UWA学堂](https://edu.uwa4d.com/course-intro/0/430?purchased=false&entrance=3)
- [Qualcomm 的 Snapdragon Profiler 工具与文档](https://www.qualcomm.com/developer/software/snapdragon-profiler)
- [Unity 手册：Profiler](https://docs.unity3d.com/Manual/Profiler.html)
- [Unity 协程文档](https://docs.unity3d.com/2022.3/Documentation/Manual/Coroutines.html)
- [Unity AssetBundle 依赖](https://docs.unity3d.com/2022.3/Documentation/Manual/AssetBundles-Dependencies.html)
