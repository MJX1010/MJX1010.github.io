---
title: Unity UGUI 与 UI 工具笔记
tags:
  - Unity
  - UGUI
  - UI
  - 工具链
status: reviewed
confidence: 0.7
visibility: public
last_curated: 2026-12-09
source_count: 13
---

## 结论

- UGUI 优化不是单点问题，通常要同时处理事件系统、布局重建、滚动列表复用、图集规范、字体资源和 UI 生产流程。
- UI 工具链的核心目标是减少重复劳动：PSD 转 Prefab、批量检查组件、自动绑定代码、图文混排、图表控件和原型调试。
- 高频 UI 的性能瓶颈常见于 `Canvas` 重建、`Layout` 递归计算、`ScrollRect` 大量实例化、字体纹理膨胀和过度使用 Mask。
- 复杂 UI 项目应建立“资源规范 + Prefab 规范 + 自动检查 + 运行时复用”的闭环。

## 适用场景

- 主界面、背包、排行榜、聊天、活动页等大量 UI 面板。
- 滚动列表元素多、打开卡顿、滑动掉帧或内存持续增长。
- UI 制作依赖人工切图、拖组件、绑定脚本，效率低且容易出错。
- TextMeshPro 图文混排、超链接、动态字体、图集管理问题频繁出现。

## 运行时优化

- 滚动列表应优先使用 Cell 复用，避免一次性实例化全部条目。
- 高频变化元素应拆到独立 `Canvas`，避免小范围变化触发大 Canvas 重建。
- 能固定尺寸的 UI 尽量避免频繁 `ContentSizeFitter`、`LayoutGroup` 和嵌套布局。
- 图片资源应进入图集，避免碎图过多造成加载、DrawCall 和管理成本。
- 遮罩、半透明、粒子和复杂 Shader 会增加 Overdraw，需要配合 Frame Debugger 检查。
- 动态字体纹理要设置合理 fallback 和字符集策略，避免字体贴图无限膨胀。

### Canvas 与 Layout

- Canvas 是 UI 批处理和重建边界，小范围变化也可能触发整个 Canvas 重新构建。
- Canvas 拆分要按更新频率、层级和材质分组，不能为了“减少重建”无限拆 Canvas。
- `LayoutGroup`、`ContentSizeFitter` 和动态文本组合使用时，要重点关注打开面板时的递归尺寸计算。
- 聊天、公告、排行榜等动态文本界面应缓存尺寸结果，避免每帧重复计算 Preferred Size。

### ScrollRect 与复用

- 复用列表要明确 Cell 生命周期：创建、绑定数据、刷新、回收、点击事件解绑。
- Cell 高度不固定时需要维护高度缓存，否则滚动定位和重排成本会很高。
- 列表刷新要区分全量刷新、局部刷新、数据变更刷新，避免每次重新生成全部 UI。
- 快速滑动、跳转定位、筛选排序和异步加载图片是列表工具必须覆盖的测试场景。

## 事件系统

- `EventSystem` 负责输入事件分发，项目中通常只应存在一个有效事件系统。
- 多摄像机、多 Canvas、世界空间 UI 要明确 `GraphicRaycaster`、排序层和事件相机。
- UI 点击穿透问题通常来自 Raycast Target、CanvasGroup、遮罩层级或 GraphicRaycaster 设置错误。
- 运行时调试 UI 事件时，优先检查是否有透明 Image 拦截、父节点 CanvasGroup 禁用交互或排序层覆盖。

## 工具链

- `PSD2UGUI` 适合把设计稿批量转换为 UGUI Prefab，但需要统一图层命名、组件映射和字体规范。
- `UGUI-Editor` / `UIEditor` 类工具适合做批量替换、引用检查、组件规范化和面板生成。
- `LoopScrollRect` 适合大列表复用，使用前要明确 Cell 尺寸、复用生命周期和数据刷新边界。
- `XCharts` 适合做图表类 UI，需要关注动态数据刷新频率和图表元素数量。
- `ProtoGUI` 适合原型和调试窗口，不宜直接替代正式 UI 框架。
- `ParticleEffectForUGUI` 适合把粒子系统直接渲染进 `CanvasRenderer`，可做遮罩和排序，不需要额外 Camera / RenderTexture / Canvas；适合 UI 特效较重的项目，但要接受 UI shader 约束并关注 Mesh Sharing 和批处理策略。
- 使用 `ParticleEffectForUGUI` 时，优先选 `UI/Additive`、`UI/Default` 这类 UI shader；如果粒子显示异常，先检查 Mask 支持、缩放、粒子数量上限和自定义 shader 顶点流。

## TextMeshPro 与图文混排

- 图文混排应统一定义 sprite asset、字体 asset、标签语法和点击区域。
- 超链接要明确点击命中范围、事件回调、颜色样式和多语言换行策略。
- 动态表情、道具图标、富文本标签要避免在运行时频繁创建材质或字体资源实例。
- 多语言项目应提前规划字体 fallback、CJK 字符集和动态加载策略。

## 排查流程

1. 先明确问题是打开卡顿、滑动掉帧、内存增长、点击异常、字体膨胀还是 DrawCall 增加。
2. 使用 Profiler 查看 CPU、UI、GC、Rendering 和内存，确认主要瓶颈。
3. 用 Frame Debugger 分析 DrawCall、材质、图集、Mask 和 Overdraw。
4. 检查 Canvas 拆分、Layout 嵌套、ScrollRect 复用、Raycast Target 和资源导入设置。
5. 修复后把规则沉淀到编辑器检查工具，例如 Raycast Target 扫描、图集归属检查和字体资源检查。

## 检查清单

- 是否存在一个页面多个 Canvas 无意义嵌套。
- 是否有大列表未做复用。
- 是否有 UI Sprite 误开 Mipmap 或 Read/Write。
- 是否有动态字体纹理异常增大。
- 是否有大量 Raycast Target 没有必要地开启。
- 是否有 UI 打开时同步加载大图或大量 Prefab。
- 是否有 Mask、透明图和粒子导致严重 Overdraw。
- 是否有设计稿转 Prefab 的命名和组件规范。

## GeekTime R2（UGUI 合批 / TMP / Spine）

### 合批与重建

- 相同材质才可能合批；改材质会拆批并触发 Canvas 重建。
- Text 尽量叠在 Image 之上，利于字体合批；减少无意义重叠。
- 变色：改顶点色通常比换材质更不易拆批。

### TextMeshPro

- 默认字体不含中文；需导入可商用中文字体并生成 Font Asset，常用字表用 UTF-8 文本喂给 Font Asset Creator。

### Spine

- Editor 非运行时与运行时包围盒不一致，常见原因：动画帧未对齐、Transform/皮肤/附件状态不同；对比前强制更新到同一帧。

## GeekTime R4（ToggleGroup 与 2022 时序）

### ToggleGroup（Unity 2022 升级常见坑）

- `OnEnable` 阶段 Group 可能 `EnsureValidState` 提前把某 Toggle `isOn=true`，若业务回调尚未绑定会「空触发」。
- 稳妥序：Awake 里先断开/延后 `group` 绑定 → 绑定业务 `onValueChanged` → 再设置 `group` 与默认选中。
- 按实际 Editor 和 UGUI 包版本复测。组件之间的启用顺序应由绑定流程显式控制。

## 从参考分辨率到实际布局与点击

`CanvasScaler` 负责画布整体比例。`RectTransform` 的锚点和偏移控制元素如何随父级移动和伸缩。`LayoutGroup` 或 `ContentSizeFitter` 可进一步驱动子元素尺寸，因此只调整画布比例不一定修复局部布局。

例如用 `Scale With Screen Size` 设计一个底部按钮区域。先确定参考分辨率与 `Match Width Or Height`，再把底部区域锚定到父容器底边。用接近参考比例和明显更窄的屏幕对照，看文字是否换行、按钮是否越出区域和触控范围是否仍匹配。多级布局时要核对实际驱动尺寸的那一层，避免两个组件同时争用位置或尺寸。

### 把视觉遮挡与点击拦截分别定位

1. 先确认事件系统与 Canvas 上的射线检测组件有效。
2. 查看最上方命中的 Graphic。透明图像也可能接收射线，检查其 `Raycast Target`，并沿祖先查 `CanvasGroup` 是否阻挡事件。
3. 对嵌套 Canvas 或不同相机的界面，检查渲染模式、相机和排序规则。不要只用 Z 轴大小推断实际绘制或点击顺序。

列表复用时，旧条目的监听器不能继续作用于新条目。绑定时保存当前业务标识，解绑时只移除本组件添加的监听器。测试快速切换数据、滚动离开后复用、关闭页面再打开，以及透明覆盖层启停。校验一次点击只产生一次业务调用。

## 为动画结束、中断与页面复用分别设计收尾

界面动画除了自然完成，还可能在关闭页面、切换状态或回收列表条目时被打断。进入动画启动时记录当前页面或绑定的标识。回调执行前确认仍属于这一轮。关闭时停止本轮动画，清理它持有的监听与资源，并把视图设置为明确的关闭状态。

例如按钮详情面板正在淡入时立刻关闭。关闭流程应能直接完成隐藏和解绑，旧淡入的完成回调不能把面板再次置为可见。若对象被池化，新一轮绑定先恢复初始透明度、遮挡规则和动画标识，再执行自己的动画。

验收正常完成、刚启动即关闭、动画中途换内容和回池后重开四种场景。检查最后的可见性、点击拦截和监听数量。使用第三方动画库时，按目标版本核对完成回调和取消回调的行为。

## 验收默认选中与字体缺字

在同一预制体放三个有相同 ToggleGroup 的 Toggle。分别记录列表刚启用、恢复已选项、用户再点击当前项、切到另一项时的业务回调。对初始化可以用不通知的赋值方法，例如 `SetIsOnWithoutNotify`，然后主动执行一次页面的初始刷新。用户切换时仍通过事件更新。验证旧项取消和新项选中都会反映到界面，同时业务选中动作只执行一次。

字体诊断可以从一行混合文本开始，例如 `菜单 A，金币 ⑴`。在相同字号和场景中分别检查主字体是否含有对应字形、字体资产是否已包含字形、后备链能否命中。静态图集可由字符表预烘焙，制作时把常用标点也列入。动态字体资产还需要可用的源字体与图集空间。后备资产会增加额外查找，使用不同字体资产也可能增加绘制开销。用冷启动与打开页面后的两组内存、图集和清晰度检查来验证改法。

TextMesh Pro 包版本会影响可见菜单和包资源布局。公共示例只需引入对应版本的 Essential Resources，不要求复制 Examples & Extras，也不要求把课程字体或截图打包。

## 渲染到界面时核对资源所有者与顶点通道

用不透明、半透明与完全透明三个区域测试 RenderTexture 显示。在同一场景分别让相机直接绘制，以及让相机把结果交给 RawImage。先对照目标是否有 Alpha、相机清屏颜色和输出尺寸，再核对 UI 材质使用直通还是预乘数据。根据当前色彩空间和渲染管线复测两个入口。

自定义 UI Shader 才需要额外顶点通道时，只在相应的 Canvas 开必要通道。逐项检查网格顶点生成了什么，Shader 实际读取哪个字段，以及同组元素是否仍能正确合批。在页面关闭、尺寸切换和回池时，按统一所有者释放临时绘制目标和该对象独占的材质。

## 逐层核对锚点、坐标转换和射线结果

对于父矩形宽度 800、横向锚点 `0.25 → 0.75` 的 RectTransform，拉伸基础宽度为 400。若 `sizeDelta.x = -40`，宽度为 360。锚点改为同一点后，基础宽度变为零，固定宽度 360 应写入 `sizeDelta.x`。在 Canvas Scaler 生效时，用当前父 RectTransform 的局部矩形计算，计算单位是 UI 局部坐标。

处理拖拽时，通过 `RectTransformUtility.ScreenPointToLocalPointInRectangle` 把指针转换到将要写入的父矩形。指针按下时优先用 `pointerEventData.pressEventCamera`，Overlay 场景的该值通常为空。转换成功说明交点落在矩形所在平面，还需要用 `rect.Contains(localPoint)` 判断范围。最后从事件系统的射线结果核对命中的 Graphic、排序和 Raycast Target 设置。用两个不同分辨率、两个重叠按钮和一个遮罩对象做最小用例。

## 参考链接

> 以下链接作为本笔记的资料来源保留。

### 官方 / 项目入口

- [Unity uGUI EventSystem 文档](https://github.com/Unity-Technologies/uGUI/blob/main/com.unity.ugui/Documentation~/EventSystem.md)
- [PSD2UGUI_X](https://github.com/sunsvip/PSD2UGUI_X)
- [XCharts 文档](https://github.com/Hengle/unity-ugui-XCharts/tree/master/Documentation~/zh)
- [LoopScrollRect](https://github.com/qiankanglai/LoopScrollRect)
- [UIEditor](https://github.com/gkjolin/UIEditor)
- [ParticleEffectForUGUI](https://github.com/mob-sakai/ParticleEffectForUGUI)

### 补充阅读

- [基于 Unity TextMeshPro 的图文混排和超链接功能](https://www.lfzxb.top/unity-textmeshpro-something/)
- [Unity UI 1.0 Canvas Scaler](https://docs.unity3d.com/Packages/com.unity.ugui%401.0/manual/script-CanvasScaler.html)
- [Unity UI ToggleGroup API](https://docs.unity3d.com/Packages/com.unity.ugui@1.0/api/UnityEngine.UI.ToggleGroup.html)
- [Unity Render Texture 手册](https://docs.unity3d.com/2022.3/Documentation/Manual/class-RenderTexture.html)
