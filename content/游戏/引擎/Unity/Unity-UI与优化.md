---
title: Unity-UI与优化
tags:
  - 游戏
  - Unity
  - UGUI
  - 性能
description: Unity UI 选型、UGUI 常见坑与优化原则总览；细节见 UGUI 专题笔记
status: reviewed
confidence: 0.75
visibility: public
last_curated: 2026-12-09
source_count: 5
---

## 结论

- 现行项目默认以 **UGUI + TextMeshPro** 为主；UI Toolkit 适合编辑器工具或新项目试点，不要在同一界面栈里混用两套布局系统。
- UI 卡顿优先查：**Canvas 重建频率、Overdraw、图集与材质打断、文本网格重建**，再查逻辑层 Update。
- 详细组件级踩坑、遮罩/层级/适配与 TMP 用法，以 [[Unity-UGUI与UI工具笔记]] 为准；本页只保留决策与优化清单。

## 选型建议

| 场景 | 建议 |
|------|------|
| 运行时游戏 HUD / 弹窗 | UGUI + TMP |
| 复杂编辑器窗体 | UI Toolkit 或 IMGUI（历史工具） |
| 多分辨率适配 | Anchor + CanvasScaler；避免每帧改 RectTransform |
| 列表/循环滚动 | 自研对象池或成熟 Scroll 方案，禁止无池实例化 |

## 优化清单（实践优先）

1. **拆 Canvas**：静态底栏与高频动效分离，减少整树重建。
2. **少改布局属性**：位置动画尽量用 AnchoredPosition；避免无意义的 `SetActive` 抖动。
3. **图集与材质**：同屏同 Atlas、少 Shader 变体；透明与不透明分批。
4. **文本**：TMP 预热常用字符；动态字符串避免每帧 `text =` 大段拼接。
5. **射线与 Graphic**：关闭不需要交互的 `Raycast Target`。
6. **Profiler**：`Canvas.BuildBatch`、`Rendering` Overdraw、GC Alloc 三条线一起看。

## 与历史学习稿的关系

- GeekTime `Unity UI.md` 中的适配、层级、遮罩、Canvas、事件与 TMP 条目已吸收为上述原则与 [[Unity-UGUI与UI工具笔记]] 结构。
- 不再在公开区保留「纯链接清单」形态。

## 用单变量实验定位 Canvas 重建

在空场景放一个 Canvas，添加 30 个静态图标和一个每秒更新多次的数字。准备两个布局，第一组共用一个 Canvas，第二组把数字放入子 Canvas。两组使用相同布局、纹理、材质和更新频率。先预热，再用 Profiler 记录 UI 构建与布局耗时，用 Frame Debugger 确认绘制批次及打断批次的原因。仅对比某一帧的 Draw Call 容易误判。应同时比较交互时段的主线程耗时和批次数。

分 Canvas 有望隔离频繁变化的几何，却可能增加绘制批次。图形的纹理、材质、遮罩和透明绘制顺序都会影响能否合批。两张同材质图之间若夹着一个重叠、需不同材质绘制的对象，单纯把它们放进同一图集也可能没有收益。

九宫格遇到边框过厚时，用同一 Canvas、同一尺寸的两个 Image，只改一个 Sprite 的 Pixels Per Unit 或 Image 的 Pixels Per Unit Multiplier。检查四边厚度及中间区域。覆盖同一页面的全局参考像素密度之前，先回归其余面板和多分辨率布局。

## 从单三角形验证 UGUI 网格修改

`VertexHelper.GetUIVertexStream` 展开索引后的三角形顶点流。遍历时把连续三个元素作为一个三角形，并保留最后一组。旧版组件用 `i < Count - 3` 作为上界时，单个三角形完全被跳过。在 Unity 2019.4.40f1 的编辑器夹具中，三个顶点输入实际得到零个顶点输出。

验证修改时同时准备单组三角形、完全重合且属性一致的两组、相同位置但 UV 或颜色不同的两组，以及顶点顺序相反的两组。只在业务确认重合部分应出现一次时启用去重，透明混合、遮罩和故意重复的图形需要渲染验收。保持原网格的索引结构可避免无变化时再次展开。网格顶点变化和 Canvas 重建成本分别测量，记录相同交互下的 CPU、GC 和合批数据。

## 参考链接

### 官方文档

- [Unity UI Manual](https://docs.unity3d.com/Manual/UISystem.html)
- [TextMesh Pro](https://docs.unity3d.com/Manual/com.unity.textmeshpro.html)

### 补充阅读

- 相关专题：[[Unity-UGUI与UI工具笔记]] · [[Unity-内存与性能优化笔记]] · [[Unity-知识索引]]
- [Unity UI 优化指南](https://unity.com/how-to/unity-ui-optimization-tips)
