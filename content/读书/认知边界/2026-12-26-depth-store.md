---
title: 角色预览画完了，深度图还要存吗？
tags:
  - 认知边界
  - 游戏性能
  - 移动GPU
  - 渲染带宽
description: 从一张 1024 × 1024 的深度图出发，沿最后一次读取决定能否丢弃，再用 Android 与 iOS 的计数器验证带宽变化。
date: 2026-12-26
status: verified
confidence: 0.9
visibility: public
last_curated: 2026-12-26
source_count: 4
---

[[读书/认知边界/mobile-game-performance|移动端游戏性能优化]] · [[读书/认知边界/2026-12-25-main-thread-scheduling|上一篇 · 主线程调度]]

打开背包，你把角色模型的材质从八份合成四份，Draw Call 已经降了。美术又要求保留披风和武器之间的正确遮挡。你发现角色预览相机每帧都在保存深度图。

**如果省掉这次保存，武器还会被披风挡住吗？** 先把「绘制角色时要用深度」和「画完后还得读深度」标在不同的时刻。

## 沿着最后一个读者往回找

下面是一个简化的 Unity 角色预览。相机每次都从清空深度开始，在同一个原生渲染通道里画完角色。颜色附件保存最终图像，深度附件在绘制中帮助判断可见性。UI 最后把这张颜色图贴到背包里。图里的两行只差一个描边步骤。［1］［2］

<figure style="border:1px solid var(--lightgray);border-radius:12px;margin:1.4em 0;padding:1em">
<div style="font-weight:650;margin-bottom:.5em">方案 A · 界面只贴颜色图</div>
<div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;text-align:center">
<span style="padding:12px 6px;background:#265f62;color:white;border-radius:8px">绘制角色<br>用颜色和深度</span><span>→</span><span style="padding:12px 6px;background:#deeae0;color:#214833;border-radius:8px">界面合成<br>只读颜色</span>
</div>
<div style="font-weight:650;margin:1em 0 .5em">方案 B · 后续通道读取原始深度做描边</div>
<div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;text-align:center">
<span style="padding:12px 6px;background:#265f62;color:white;border-radius:8px">绘制角色<br>用颜色和深度</span><span>→</span><span style="padding:12px 6px;background:#f7d8ab;color:#623915;border-radius:8px">描边再合成<br>读颜色和深度</span>
</div>
<figcaption style="margin-top:.8em">箭头表示跨越原生渲染通道的边界。两种方案都要在通道内做深度测试。</figcaption>
</figure>

<details>
<summary>先判断哪一行可以省掉深度保存，再看提示</summary>
<p>假设离开左侧方框时，深度值立刻变得不可用。沿着箭头走到右边，哪一个步骤会缺少输入？</p>
</details>

方案 A 可以把这个通道结束时的深度存储动作设为 `DontCare`。通道内仍可照常写深度、做深度测试。方案 B 的描边会读取这份深度，所以需要保留它。假如引擎在更早的时候已经复制出一张独立的深度纹理，描边只读副本，就要重新追踪原附件的最后一次使用。［1］［2］

这与编译器判断一个变量何时结束使用很像。想象一份中间结果，只要后面还有一条实际会执行的路径要读取它，就要保留到那次读取结束。渲染里特别容易漏掉只在某个画质档、某个相机或选中角色时才出现的路径。

## 差一项存储动作，流量能差多少

许多移动 GPU 会把画面分成小块处理，先把当前小块的中间结果放在片上。通道结束时，后面还要用的结果可能需要写回外部内存。告诉 GPU 某个附件的内容从此可以丢弃，就给了它省掉这次写回的机会。［1］［3］

假设预览目标是 1024 × 1024，深度格式为每像素 32 位，每像素一个样本，每秒实际重画 60 次。先按无压缩、整张写回一次计算。

| 计算项 | 结果 |
| --- | ---: |
| 每次写回 | 1024 × 1024 × 4 字节 = 4 MiB |
| 每秒写回 60 次 | 240 MiB/s |
| 只在角色转动时重画，每秒 15 次 | 60 MiB/s |

<details>
<summary>如果预览窗口在屏幕上缩小一半，写回也会减少吗？</summary>
<p>先看相机实际渲染目标的尺寸。若只是缩小 UI 显示矩形，相机仍往 1024 × 1024 的目标画，表里的估算不变。把渲染目标的宽、高都减半，每次才会从 4 MiB 降到 1 MiB。</p>
</details>

这个算法估计的是每秒传送的数据量。重复使用同一张 4 MiB 的缓冲区，也可以产生每秒 240 MiB 的逻辑写入量。实际外部流量还受压缩、缓存、通道合并和驱动实现影响。Unity 也明确提示，部分平台可能忽略存储动作。［1］［2］

Khronos 的 Vulkan 示例给了一个实测对照。示例在 2220 × 1080、约 60 FPS 的条件下，省去后续用不到的深度保存后，外部写入从 986.3 降到 431.5 MiB/s，差值为 554.8 MiB/s。它与每帧一次、32 位未压缩写回的估算处在同一量级。上表的背包案例是教学推算，这组数据来自该公开示例。［1］

## 在两台手机上验证

先写下可被推翻的预测。方案 A 只改深度附件的结束动作后，画面应一致，且单位重画次数对应的外部写入量应下降。若 GPU 原先受访存限制，GPU 帧耗时还有机会下降。

1. 在可控的测试场景里固定模型、视角、目标尺寸、深度格式和重画频率。确认预览相机实际用的原生通道，以及最后一个深度读者。基线组使用 `Store`，试验组只把通道末尾的深度动作改为 `DontCare`。两组都保留相同的深度清除和颜色保存设置。
2. 分别在同一台 Android 手机和同一台 iPhone 上交替跑两组。保持起始热状态近似。回放转身、换装、切换选中描边和关闭重开。若描边使用原始深度，保留那条路径的保存动作。画面异常就先查遗漏的读取依赖。
3. **Android** 用 Android Performance Analyzer 的系统追踪检查 GPU 队列和可用的 GPU 计数器。在设备支持时，看同一时段的外部写入量或写带宽。记录设备与计数器的准确名称。若只有 GPU 总耗时，就把带宽是否下降留为待证。［4］
4. **iOS** 用 Xcode 的 Metal 帧捕获核对渲染通道的附件和存储动作，再用 Instruments 的 Metal System Trace 或 Metal 调试器查看设备可用的写入计数器。注意整段的纹理写入还可能包含其他通道和着色器的显式写入。［3］

若工具给出的是每秒写入量，用选定时间窗内的平均写带宽乘以时长，再除以实际重画次数，对照两组结果。整机计数器会混入别的工作，所以还要重复同一操作，观察差值是否稳定。

最值得保留的一种结果是**写入量下降，GPU 帧耗时几乎不变**。这说明在这次测试条件下，减少写入的目标有证据支持。想判断是否值得作为帧率优化上线，还要继续检查关键路径和长帧表现。

## 参考链接

- ［1］Khronos，Vulkan 性能样例。附带宽计算、深度附件对照与实测图。[Appropriate use of render pass attachments](https://docs.vulkan.org/samples/latest/samples/performance/render_passes/README.html)
- ［2］Unity 2022.3，存储动作的语义和平台支持。[RenderBufferStoreAction](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Rendering.RenderBufferStoreAction.html)
- ［3］Apple，WWDC 2020，片上分块处理、存储动作与纹理写入计数器。[Optimize Metal apps and games with GPU counters](https://developer.apple.com/videos/play/wwdc2020/10603/)
- ［4］Google，Android Performance Analyzer 的 GPU 轨道、采样方式和设备限制。[Understand trace data](https://developer.android.com/android-performance-analyzer/view/data)

## 三道自测题

1. 一张 512 × 512、每像素 32 位、单采样的深度图，每秒完整写回 30 次。忽略压缩后，逻辑写入量是多少 MiB/s？
2. 后续独立渲染通道要读取原始深度做描边，也没有深度副本。前一通道结束时，深度附件应选 `Store` 还是 `DontCare`？
3. 外部写带宽从 900 降到 700 MiB/s，GPU 帧耗时和长帧比例基本相同。下列哪项得到数据支持？A．写带宽下降。B．长帧已减少。C．两者都成立。

<details>
<summary>作答后核对答案</summary>
<ol>
<li>30 MiB/s。每次 512 × 512 × 4 字节，恰好 1 MiB。</li>
<li>Store。下一个通道需要这份深度，必须保证内容有效。</li>
<li>A。每秒少写 200 MiB，长帧比例仍保持原值。</li>
</ol>
</details>
