---
title: 主线程的 12 ms，究竟花在了哪里？
tags:
  - 认知边界
  - 游戏性能
  - CPU调度
  - Android
  - iOS
description: 用背包打开时的两段时间线，区分线程执行、等待依赖与唤醒后排队，判断省下的 1 ms 能否让画面提前出现。
date: 2026-12-25
status: verified
confidence: 0.9
visibility: public
last_curated: 2026-12-25
source_count: 4
---

[[读书/认知边界/mobile-game-performance|移动端游戏性能优化]] · [[读书/认知边界/2026-12-24-mobile-frame-pacing|上一篇 · 帧节奏]]

战斗中点开背包，偶尔要多等一帧才能看到第一排物品。沿着上一篇的办法从屏幕往回找，你已经确认这次渲染提交晚了。Unity Profiler 里，打开背包的主线程标记从 10 ms 拉长到 **12 ms**。

你发现排序可以从 2 ms 缩到 1 ms。假如这次只差 1 ms 就能赶上提交，先改排序能救回这一帧吗？

## 先看哪段变长了

下面是两次打开同一个背包的**教学示例**。0 ms 为点击处理开始的时刻。两次都要等一份已经在后台准备的物品快照。主线程先排序，再等待快照，最后把两份结果绑定到列表。假设后续渲染耗时固定，列表最晚须在第 11 ms 结束绑定，才能赶上这一帧。

<figure style="margin:1.4em 0;padding:1em;border:1px solid var(--lightgray);border-radius:10px">
<div style="font-weight:600;margin-bottom:.5em">正常打开 · 10 ms</div>
<div style="display:grid;grid-template-columns:2fr 5fr 1fr 2fr 2fr;text-align:center;font-size:.88em;line-height:2.6;font-variant-numeric:tabular-nums">
<span style="background:#215e70;color:white">2</span><span style="background:#d7e2e4;color:#182f36">5</span><span style="background:#f1c372;color:#4c3012">1</span><span style="background:#215e70;color:white">2</span><span></span>
</div>
<div style="font-weight:600;margin:.95em 0 .5em">卡顿时 · 12 ms</div>
<div style="display:grid;grid-template-columns:2fr 5fr 3fr 2fr;text-align:center;font-size:.88em;line-height:2.6;font-variant-numeric:tabular-nums">
<span style="background:#215e70;color:white">2</span><span style="background:#d7e2e4;color:#182f36">5</span><span style="background:#f1c372;color:#4c3012">3</span><span style="background:#215e70;color:white">2</span>
</div>
<div style="display:flex;justify-content:space-between;border-top:1px solid var(--lightgray);padding-top:.4em;font-size:.86em"><span>0 ms</span><span>6 ms</span><span>12 ms</span></div>
<figcaption style="margin-top:.85em">从左到右依次是排序、等待快照、就绪后排队、绑定。每格数字为这段持续的毫秒数，两行共用时间轴。</figcaption>
</figure>

先别急着算总和。看两行里最大的那块，它花了 5 ms。再看多出来的 2 ms，究竟长在哪一块？

<details>
<summary>提示一 · 从快照就绪的那一刻往右看</summary>
<p>两次都是第 7 ms 收到快照就绪信号。正常那次第 8 ms 恢复执行，卡顿那次第 10 ms 才恢复。把「收到信号」和「下一次运行」分别圈起来。</p>
</details>

<details>
<summary>提示二 · 在这 12 ms 内，哪个阶段真的占用了 CPU？</summary>
<p>沿着这一个线程看。排序用了 2 ms，绑定又用了 2 ms。后台线程准备快照时使用的 CPU 时间，应记在后台线程名下。</p>
</details>

## 被唤醒和开始运行之间，还有一段时间

一个线程等待某个条件时，操作系统可以把 CPU 让给其他线程。条件满足后，这个线程有资格继续执行。调度器还得把它安排到某个 CPU 核心上。Android 的 Perfetto 和 Apple 的 System Trace 都可以用这些状态解释线程经历了什么。［1］［2］

| 状态 | 卡顿样本中的时间 | 含义 |
| --- | --- | --- |
| 运行中，Running | 0～2、10～12 ms | 线程正在 CPU 上执行，合计 4 ms |
| 阻塞，Blocked | 2～7 ms | 本例中线程等待快照，历时 5 ms |
| 就绪，Runnable | 7～10 ms | 快照已就绪，线程又等了 3 ms 才获得 CPU |

这次操作从开始到结束经过了 12 ms，其中主线程在 CPU 上执行了 4 ms。**两次操作相差的 2 ms，全部落在唤醒后等待运行的阶段。** 这个判断只定位了时间差。要解释排队为何变长，还要核对当时哪些线程在运行、有哪些可用核心，以及这段现象能否稳定复现。［1］

Apple 的一次真实追踪里，锁释放以后，被唤醒的线程又等了约 98 微秒才重新获得 CPU。多次这样的等待会积累起来。Time Profiler 采样的是 CPU 上正在运行的工作。一个大半时间都在等待的调用，即使很晚才返回，在热点榜上也可能排得很靠后。［2］［3］

## 省下 1 ms，能换回这一帧吗？

想象两条装配线，一条负责准备外壳，一条负责准备电路板，最后一起组装。外壳在第 2 分钟完成，电路板在第 7 分钟送到。把外壳提前 1 分钟做好，组装工位能提前开工吗？

回到背包。假设快照独立准备，仍在第 7 ms 就绪，唤醒后的排队仍是 3 ms。保持其他条件一致，每次只改一项。

| 改动 | 绑定区间 | 赶上？ |
| --- | ---: | --- |
| 原样 | 10～12 ms | 否 |
| 排序省 1 ms | 10～12 ms | 否 |
| 排队省 1 ms | 9～11 ms | 是 |
| 绑定省 1 ms | 10～11 ms | 是 |

排序省出来的 1 ms 全变成了等待快照的时间。这个例子可以压缩成一个式子。

**完成时刻 = max（排序完成时刻，快照就绪时刻）＋ 就绪后排队时长 ＋ 绑定时长。**

式子只描述这里的依赖关系。若后台任务要等排序结束才启动，两个阶段就改成了串行。画出依赖关系以后，才能算清省下的时间会不会沿着**关键路径**传到提交点。这里还有一个容易忽略的区别。排队解释了两次回放的差异，缩短绑定也能补回这次错过的 1 ms。

## 后台预取会拖慢打开背包吗？

假设背包打开时，另一组与首屏无关的缩略图预取任务也在执行。要检验的预测是，**把这组任务推迟到首屏绑定后，主线程唤醒后的等待会缩短，快照就绪时刻和绑定工作量基本稳定。**

### 先找到同一次操作

用同一构建、同一存档、相同预热与缓存状态，记录一次完整的「点击、快照就绪、开始绑定、结束绑定、首屏呈现」。在 Unity CPU Profiler 的 Timeline 里找实际执行这段脚本的线程。若用的是 Unity Job，可用 Show Flow Events 追踪依赖。对齐平台记录时，用同一事件标识或已校准的时间标记，核对线程名与线程 ID。Unity 脚本所在的线程和平台 UI 线程可能不同。［4］

### 找到唤醒点，再量到下一次运行

- **Android** 在包含调度和唤醒事件的 Perfetto 记录里，展开目标进程和线程。用 `sched_waking` 附近的唤醒记录定位候选点，用 `sched_switch` 核对它何时真正切入 CPU。对照线程状态轨和唤醒来源。若记录只有运行片段，中间空白的性质仍待确认。［1］
- **iOS** 在 Instruments 中使用 System Trace 或加入 Thread State Trace。选中同一段操作，检查目标线程从 Blocked 到 Runnable，再到 Running 的变化。若能看到调用栈或唤醒来源，就核对它是否对应快照完成。在 Time Profiler 中查看实际运行时的热点。可见轨道和详情受系统、工具版本及采集配置影响。［2］［3］

### 给假设一次失败的机会

在每台手机上交替重复原版和推迟预取版。只改变无关预取的启动时机，保留首屏数据、图片内容与操作顺序。记录每次快照就绪时刻、第一次恢复执行时刻、绑定结束时刻和首屏呈现时刻。

若排队稳定缩短、绑定提前且迟到次数减少，结果支持预取竞争的假设。若只有快照更早就绪，优先查后台依赖。若绑定提前而首屏呈现没变，沿渲染提交和显示队列继续追。最后再滚动到下一屏，确认推迟预取有没有把卡顿移到那里。

## 参考链接

- ［1］Perfetto，调度切换、线程唤醒及等待运行的原因，见 Scheduling wakeups and latency analysis。[CPU Scheduling events](https://perfetto.dev/docs/data-sources/cpu-scheduling)
- ［2］Apple，WWDC 2016，Graphasaurus 示例展示锁释放后的调度等待，文字稿可查「98 microseconds」。[System Trace in Depth](https://developer.apple.com/videos/play/wwdc2016/411/)
- ［3］Apple，WWDC 2023，用 Thread State Trace 查看阻塞位置和调用栈。[Analyze hangs with Instruments](https://developer.apple.com/videos/play/wwdc2023/10248/)
- ［4］Unity 2022.3，跨线程时间轴与 Job 依赖，见 Timeline view 和 Flow Events。[CPU Usage Profiler module](https://docs.unity3d.com/2022.3/Documentation/Manual/ProfilerCPU.html)

## 三道自测题

1. 一次操作从第 0 ms 持续到第 14 ms。目标线程在 0～3 ms 和 11～14 ms 运行，其余时间都在阻塞或排队。它实际占用了多少毫秒的 CPU？
2. 两次操作都在第 6 ms 被唤醒。甲在第 7 ms 恢复执行，乙在第 10 ms 恢复执行。乙比甲多等了多少毫秒？多出的时间属于「阻塞」还是「就绪」？
3. 地图标记布局在第 4 ms 完成，独立准备的地形数据在第 9 ms 就绪。两者齐备后固定排队 1 ms，再绘制 2 ms。只把布局提前到第 2 ms 完成，最终在第几毫秒画完？

<details>
<summary>作答后核对答案</summary>
<ol>
<li>6 ms。两段运行时间各占 3 ms。14 ms 是整段操作经过的时间。</li>
<li>多等了 3 ms，属于就绪。甲等了 1 ms，乙等了 4 ms，两者都已被唤醒。</li>
<li>第 12 ms。地形数据决定了最早能继续的时刻。取 2 和 9 中较大的数，再加 1 和 2。</li>
</ol>
</details>
