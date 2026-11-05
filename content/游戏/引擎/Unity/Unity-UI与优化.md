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
last_curated: 2026-10-29
source_count: 4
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

## 参考链接

### 官方文档

- [Unity UI Manual](https://docs.unity3d.com/Manual/UISystem.html)
- [TextMesh Pro](https://docs.unity3d.com/Manual/com.unity.textmeshpro.html)

### 补充阅读

- 相关专题：[[Unity-UGUI与UI工具笔记]] · [[Unity-内存与性能优化笔记]] · [[Unity-知识索引]]