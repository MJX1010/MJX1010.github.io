---
title: 平均帧率接近 60，为什么真机还是卡？
tags:
  - 认知边界
  - 游戏性能
  - 帧节奏
description: 两段回放的平均帧率、P95 和 P99 完全相同。保留呈现顺序，找出转镜时连续卡顿的那三分之一秒。
date: 2026-12-24
modified: 2026-12-25
status: verified
confidence: 0.9
visibility: public
last_curated: 2026-12-25
source_count: 5
---

[[读书/认知边界/mobile-game-performance|移动端游戏性能优化]] · 帧节奏

玩家拖动镜头扫过一排敌人，反馈说「转到桥头时，画面突然一顿」。你拿到两份 10 秒回放，平均都是 **59 FPS**，呈现间隔的 P95 都是 **16.67 ms**，P99 都是 **33.33 ms**。只看这三列，你能指出哪份回放最值得先看吗？

## 一张报表漏掉了什么

以下为教学数据。屏幕固定 60 Hz，目标 60 FPS。每次显示一张不同于上一帧的新画面，就记下呈现时刻。把相邻时刻相减，得到**新画面之间的间隔**。两份回放各有 590 个完整间隔，其中 580 个跨一次刷新，10 个跨两次刷新。为便于手算，忽略测量噪声。［1］［2］

先把超过 25 ms 的间隔标出来。这个阈值取在本例的一次与两次刷新之间。图中每格是一秒，数字是按结束时刻归入这一秒的长间隔次数。

<figure style="margin:1.3em 0;padding:1em;border:1px solid var(--lightgray);border-radius:10px">
<div style="font-weight:600;margin-bottom:.4em">回放 A</div>
<div style="display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:3px;text-align:center;line-height:2.2;font-variant-numeric:tabular-nums">
<span style="background:var(--highlight)">1</span><span style="background:var(--highlight)">1</span><span style="background:var(--highlight)">1</span><span style="background:var(--highlight)">1</span><span style="background:var(--highlight)">1</span><span style="background:var(--highlight)">1</span><span style="background:var(--highlight)">1</span><span style="background:var(--highlight)">1</span><span style="background:var(--highlight)">1</span><span style="background:var(--highlight)">1</span>
</div>
<div style="font-weight:600;margin:.9em 0 .4em">回放 B</div>
<div style="display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:3px;text-align:center;line-height:2.2;font-variant-numeric:tabular-nums">
<span>0</span><span>0</span><span>0</span><span>0</span><strong style="background:#963b25;color:white;border-radius:4px">10</strong><span>0</span><span>0</span><span>0</span><span>0</span><span>0</span>
</div>
<div style="display:flex;justify-content:space-between;border-top:1px solid var(--lightgray);padding-top:.4em;font-size:.86em"><span>第 1 秒</span><span>第 10 秒</span></div>
<figcaption style="margin-top:.85em">A 每秒一次，B 的十次都落在第 5 秒。要确认它们是否连续，还得查看这一秒内的原始顺序。</figcaption>
</figure>

<details>
<summary>先猜一猜，为什么 P99 也分不出 A 和 B？</summary>
<p>把所有间隔写到卡片上。求分位数时要把卡片按长短排列。排列完成后，你还能从卡片的先后次序找出桥头那一秒吗？</p>
</details>

两份回放都跨越了 580 + 10 × 2 = 600 次刷新，正好 10 秒。590 次新画面间隔除以 10 秒，得到 59 FPS。按从小到大排序后取最近秩，P95 在第 561 位，P99 在第 585 位。两份数据的这些位置都一模一样。**把间隔顺序打乱，平均值和分位数都会保留，连续卡顿的位置却丢了。**

现在放大 B 的第 5 秒。原始记录显示，十个 33.33 ms 间隔首尾相接。镜头有约三分之一秒只按 30 FPS 的节奏更新。假设镜头匀速转动，每秒扫过 180°，每张新画面的角度变化就从 3° 增至 6°。A 偶尔跳一步，B 连续跳十步。如果你正跟着目标移动准星，哪一段更值得回放？

## 从呈现时刻往回查

Apple 在一次 Metal 性能演示中，先从显示轨道找出 50、33、16 ms 交替出现的间隔，再回到渲染工作。你也可以把排查起点放在 B 的第一个长间隔。［3］

以下两帧用上一张画面出现的时刻作为 0 ms。假设这一帧必须赶在 15 ms 之前完成 GPU 工作，才能在约 16.67 ms 呈现。错过后，下一次展示机会在约 33.33 ms。**15 ms 是教学假设**，真机要用具体设备和显示管线的时序。

| 时刻或区间 | 样本甲 | 样本乙 |
| --- | ---: | ---: |
| CPU 提交完成 | 4 ms | 14 ms |
| GPU 执行 | 5～18 ms | 15～20 ms |
| 新画面呈现 | 33.33 ms | 33.33 ms |

如果只能把 GPU 执行时间缩短 4 ms，并且开工时刻保持原值，哪一帧能赶上？

<details>
<summary>展开计算，再决定先查哪个线程</summary>
<p>甲从 18 ms 提前到 14 ms，能赶上。乙从 20 ms 提前到 16 ms，仍会错过。乙的 GPU 到截止时刻才开始工作，先查为什么提交落在 14 ms，以及提交后是否还在排队。</p>
</details>

Unity 主线程里的 `Gfx.WaitForPresentOnGfxThread` 能告诉你等待发生在哪里。对照同一时段的渲染线程，若它还在准备命令，就查提交前的工作。若它停在 `Gfx.PresentFrame`，还要拆开 GPU 工作和等待显示刷新的时间。多帧流水线允许 CPU 和 GPU 处理不同帧，关联时优先用追踪工具给出的帧标识、依赖关系或呈现事件。［4］

## 减少像素能消掉桥头的连续卡顿吗？

先写下预测。如果瓶颈来自受分辨率影响的 GPU 工作，降低渲染比例后，对应的 GPU 阶段应当缩短，桥头的连续长间隔也应当减少。

1. 在同一设备上固定回放、包版本、目标帧率、实际刷新模式和起始热状态，关闭动态分辨率。用同一段转镜动作分别跑原画质和试验画质，交替重复。Android 和 iPhone 各自做前后对照。
2. 试验组只把内部渲染目标的宽和高各缩到原来的 80%，核实实际尺寸。像素数变成 64%，屏幕输出分辨率保持一致。
3. 每轮记下桥头窗口内的最长连续长间隔数、对应 GPU 执行区间和 CPU 提交时刻。若设备采用可变刷新或目标帧率低于 60 FPS，按实际目标节奏重新选阈值。

**Android** 可以在 Perfetto 里对照应用线程和可用的显示轨道。FrameTimeline 文档列出 Android 12 及以上的要求和 SurfaceView 限制。先确认被追踪的确实是游戏画面。应用侧 Actual Timeline 的结束点代表该帧完成相关工作并交给合成器的时间，实际显示仍需对应的呈现证据。［2］

**iOS** 可用 Instruments 的 Game Performance Overview，对照 On Display、CPU 和 GPU 轨道。找出长间隔后，用 Metal System Trace 查看那几帧的依赖与执行细节。模板名称与可用轨道随工具版本和设备变化。［5］

如果 GPU 执行从 13 ms 降到 9 ms，最长连续长间隔仍是十个，就记录 GPU 耗时下降，接着查 CPU 迟交和排队。若采集里缺少实际呈现事件，就把「连续卡顿是否改善」留作待验证。下一篇沿着样本乙往回查。[[读书/认知边界/2026-12-25-main-thread-scheduling|主线程的 12 ms，究竟花在了哪里？]]

## 参考链接

- ［1］Google，刷新节奏、呈现队列和缓冲等待。[Frame Pacing library](https://developer.android.com/games/sdk/frame-pacing/)
- ［2］Perfetto，应用与合成器时间线的定义及适用范围。[Android Jank detection with FrameTimeline](https://perfetto.dev/docs/data-sources/frametimeline)
- ［3］Apple，WWDC 2018，显示轨道上的间隔波动案例。[Metal Game Performance Optimization](https://developer.apple.com/videos/play/wwdc2018/612/)
- ［4］Unity 2022.3，渲染线程和呈现等待标记。[Profiler markers](https://docs.unity3d.com/2022.3/Documentation/Manual/profiler-markers.html)
- ［5］Apple，如何从 On Display 定位到 Metal 的具体工作。[Explore power, performance, and scale for games on iPhone and iPad](https://developer.apple.com/videos/play/meet-with-apple/242/)

## 三道自测题

1. 用短、长表示两种间隔。序列甲为「长短长短长短」，乙为「短短短长长长」。两者的 P99 是否相同？最长连续长间隔各有几个？
2. 一帧在 12 ms 开始执行 GPU 工作，原需 6 ms，必须在 15 ms 之前完成。只把执行时长缩短 2 ms，能否赶上？
3. 某次采集只有 Unity 的呈现等待标记和 GPU 执行区间。降低渲染比例后，两项时长均下降。能否据此确认连续长呈现间隔已减少？

<details>
<summary>作答后核对答案</summary>
<ol>
<li>P99 相同。甲最长连续 1 个，乙最长连续 3 个。两组间隔的数值和数量相同，排列不同。</li>
<li>不能。执行时长变成 4 ms，完成时刻是 16 ms，仍晚于截止时刻。</li>
<li>不能。需要能对应到游戏画面的连续呈现时刻，才能算出最长连续长间隔。</li>
</ol>
</details>
