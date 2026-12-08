---
title: 图形学与Shader入门
tags:
  - 计算机
  - 图形学
  - Shader
description: 向量/矩阵与 Unity Shader 实践入口（个人笔记提炼）
status: reviewed
confidence: 0.8
visibility: public
last_curated: 2026-12-09
source_count: 7
---

> 正文使用通用图形学概念与 Unity 2022.3 示例。具体渲染管线的接口按项目版本核对。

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

## 从坐标空间定位光照和顶点变换问题

顶点位置通常从对象空间经世界、视图变换进入裁剪空间。在透视投影中，裁剪空间的位置还会按齐次分量完成透视除法。法线用于方向和光照计算。对象存在非均匀缩放时，应使用对应线性变换的逆转置，或使用目标管线提供的法线变换函数，并进行归一化。

| 需要比较的量 | 常见空间 | 核对点 |
| --- | --- | --- |
| 顶点位置与对象原点 | 对象空间 | 模型是否在正确枢轴下输入 |
| 表面法线与光方向 | 同一个世界空间或视图空间 | 两个方向是否使用同一空间及方向约定 |
| 片元位置与屏幕坐标 | 裁剪或屏幕空间 | 投影后分量、屏幕翻转和渲染目标是否一致 |

用一个立方体和一盏固定方向的光验证。先把归一化后的法线映射为颜色查看，旋转相机确认颜色变化符合所选空间，再给模型设置非均匀缩放，检查光照边界是否跟随正确的表面方向。若几何位置正确而亮暗翻转，优先对照法线、光方向和裁剪面的约定。

原有 Built-in、URP 或其他管线写法需要对应各自着色器库。复制示例前确认使用的入口、变换函数和渲染 Pass。

## 区分椭圆的参数角与从中心看见的角度

半长轴为 `a`、半短轴为 `b` 的轴对齐椭圆可以写成 `x = a cos(t)`、`y = b sin(t)`。这里的 `t` 用于沿椭圆采样。由中心到该点的几何方向是 `atan2(y, x)`。当两条轴长不同时，两种角度一般不同。

取 `a = 2`、`b = 1`、`t = π/4`，得到约 `(1.4142, 0.7071)`。从中心观察的方向角约为 `26.565°`，参数角是 `45°`。绘制路径时逐步增加参数角即可；按视线方向做点选或角度判断时，用几何方向或建立对应求交计算。

绕中心旋转时先减去中心，把局部点乘二维旋转矩阵，再把中心加回去。如果绘图坐标的 Y 轴向下，屏幕观察到的旋转方向可能与数学坐标的正角方向相反。验证选用中心、上下左右端点和一个非轴向点，避免只测对称点漏掉符号错误。

## 区分共享材质、实例材质和单对象覆盖

在测试场景给两个 Renderer 使用同一材质。修改共享材质可影响两者。访问 `Renderer.material` 时，Unity 能为 Renderer 取得实例材质，以便单独修改。代码创建或持有实例时，应明确销毁时机，避免反复开关对象积累资源。只需覆盖少量参数的场景，可以评估 `MaterialPropertyBlock`，并在目标渲染管线测量批处理和内存表现。

最小验证含三帧。第一帧确认两者共享起始材质，第二帧只改变左侧对象的颜色，第三帧释放左侧实例并回读资源状态。若材质涉及透明显示，再单独查看混合状态、源颜色和 Alpha 的解释方式。

[Unity 2022.3 的 Renderer.material API](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Renderer-material.html)

## 用方向和椭圆约束计算屏幕边缘指示器

把目标投影到屏幕，再统一到界面坐标。判断可见性需要同时检查投影是否有效和坐标是否在可用矩形内。相机后方的目标单独制定方向策略。对分屏、DPI 缩放和安全区，先使用实际承载界面的坐标与范围。

当目标落在屏幕外，令 d=(dx,dy) 表示从可用区域中心指向目标投影的方向，椭圆横纵半径分别为 a、b。将 d 乘上 1/√((dx/a)²+(dy/b)²) 即落到椭圆边缘。该形式无须计算斜率，竖直方向也可直接处理。零方向或半径无效时应使用约定的隐藏或降级策略。

按正上、正右、斜上、屏幕中心、分屏偏移以及屏幕尺寸变化逐项检查。对每个边缘点回代椭圆方程，验证绝对位置之外还应验证指示器的朝向。

## 把坐标变换、顶点数据和混合分开验证

画一个带投影的立方体，逐步替换顶点和片元阶段。顶点阶段输出裁剪坐标，纹理坐标通过相应插值字段传到片元阶段。比较法线与视线时先变换到同一空间。非均匀缩放下应采用渲染管线提供的法线变换，普通方向矩阵可能改变法线与表面的垂直关系。把数学坐标转换到屏幕时按目标 API 的原点、轴和投影范围处理，避免统一套用 Y 轴翻转。

### 用同一个颜色核对两种 Alpha 约定

先选在线性空间下的 RGB 和一个不透明背景，手算一次覆盖。直通颜色乘 Alpha 后再与背景混合。预乘颜色已经包含那次乘法，应与预乘混合因子配套。中间 RenderTexture 若继续携带 Alpha，也要一致设置清屏颜色、目标格式，以及最终 UI 材质的混合规则。

```python
from math import isclose

def over_opaque(original, alpha, backdrop):
    return tuple(a * alpha + b * (1 - alpha) for a, b in zip(original, backdrop))

def over_opaque_premultiplied(premultiplied, alpha, backdrop):
    return tuple(a + b * (1 - alpha) for a, b in zip(premultiplied, backdrop))

color = (0.8, 0.4, 0.2)
background = (0.2, 0.3, 0.4)
alpha = 0.5
from_straight = over_opaque(color, alpha, background)
premultiplied = tuple(channel * alpha for channel in color)
from_premultiplied = over_opaque_premultiplied(premultiplied, alpha, background)
assert all(isclose(a, b) for a, b in zip(from_straight, from_premultiplied))
assert all(isclose(a, b) for a, b in zip(from_straight, (0.5, 0.35, 0.3)))
```

这是两种数学表达在同一不透明背景上的对照。场景验收再分别检查直接显示、离屏合成、缩放边缘和目标设备，避免把混合问题误判为贴图本身变黑。

## 参考链接

### 官方文档

- [Unity Shader Lab](https://docs.unity3d.com/Manual/SL-Reference.html)

### 补充阅读

- [[Unity-UI与优化]] · [[算法与计算机基础]]
- [Unreal 世界到 Widget 投影 API](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/UMG/Blueprint/UWidgetLayoutLibrary/ProjectWorldLoca-)
- [Unity Shader 语义](https://docs.unity3d.com/2022.3/Documentation/Manual/SL-ShaderSemantics.html)
