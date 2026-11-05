---
title: 图形学与Shader入门
tags:
  - 计算机
  - 图形学
  - Shader
description: 向量/矩阵与 Unity Shader 实践入口（个人笔记提炼）
status: draft
confidence: 0.5
visibility: public
last_curated: 2026-10-30
source_count: 5
---

> 未系统对照最新 URP/HDRP 文档，标 draft。

## 结论

- 先掌握向量点乘/叉乘、夹角与旋转，再进 Shader；矩阵用于变换合成。
- Unity 中 `sharedMaterial` 与 `material` 实例化语义不同，改属性前先分清是否共享。
- 不支持透明度混合的 Shader 会出现「压黑半透」；RT/Spine 等路径要选对材质。

## 学习顺序

1. 向量、三角、圆/椭圆参数方程（圆边点公式）。
2. 变换与相机基础。
3. 固定管线概念 → 可编程 Shader → URP 路线。

## GeekTime R4（向量基础与 Unity）

### 向量直觉（Unity）

- 模长用 `magnitude`；比大小优先 `sqrMagnitude`。  
- 归一化：`normalized` / `Normalize`；限长：`ClampMagnitude`。  
- 标量乘改变长度（负号反向）；加减表示位移与相对位置。

## 参考链接

### 官方文档

- [Unity Shader Lab](https://docs.unity3d.com/Manual/SL-Reference.html)

### 补充阅读

- [[Unity-UI与优化]] · [[算法与计算机基础]]
