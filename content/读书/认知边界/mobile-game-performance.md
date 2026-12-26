---
title: 移动端游戏性能优化学习路线
tags:
  - 认知边界
  - 游戏性能
  - Android
  - iOS
description: 用 Android 与 iOS 真机的证据定位掉帧、内存高峰、加载、热降频与线上回归。
date: 2026-12-24
modified: 2026-12-26
status: verified
confidence: 0.9
visibility: public
last_curated: 2026-12-26
source_count: 7
---

[[读书/认知边界/_index|返回认知边界]]

从已有的 [[Unity-内存与性能优化笔记]]、[[Unity-UI与优化]] 和 [[Unity-Android-iOS平台问题笔记]] 出发。先用同一段真机记录对齐引擎工作、系统调度和屏幕呈现，再把这个方法用到资源、内存与热稳定。Android 和 iOS 使用同一组诊断问题，各自选择能获取相应证据的工具。［1］［2］

## 从一帧卡顿开始

1. [[读书/认知边界/2026-12-24-mobile-frame-pacing|平均帧率接近 60，为什么真机还是卡？]] 用呈现顺序找出连续长间隔，再追到提交与 GPU 执行。
2. [[读书/认知边界/2026-12-25-main-thread-scheduling|主线程的 12 ms，究竟花在了哪里？]] 把一次迟交拆成运行、阻塞与就绪，判断哪一步能让结果更早交付。
3. [[读书/认知边界/2026-12-26-depth-store|角色预览画完了，深度图还要存吗？]] 找出最后一个深度读者，用真机计数器核对写回成本。

## 学习顺序

| 顺序 | 学习内容 | 完成时能做什么 |
| --- | --- | --- |
| 1 | 帧交付、调度、呈现间隔与输入延迟 | 选中一次长间隔，判断生产、排队和显示中的哪一步失约 |
| 2 | 主线程、渲染线程、Job 与 IL2CPP 热路径 | 用运行、等待和同步状态区分 CPU 过忙与任务依赖，判断分帧和并行能否缩短关键路径 |
| 3 | 移动端 GPU 与带宽 | 用单变量实验区分提交、像素、几何、着色器及带宽开销，解释合批下降但 GPU 变慢的情形 |
| 4 | 托管／原生／图形内存、峰值与系统终止 | 追踪切场景时的新旧资源共存，用 Android 进程指标和 iOS 内存压力证据核对峰值及释放 |
| 5 | 启动、加载、包体与资源交付 | 分段计时冷启动、下载、磁盘读取、解压、反序列化、Shader 准备、GPU 上传和首次可交互 |
| 6 | UI、动画、粒子、物理、音频及实时网络 | 用同一交互回放找到高成本阶段，衡量 LOD、更新频率、缓冲和降级对画面、声音与操作的影响 |
| 7 | 发热、功耗与画质档位 | 比较冷机和持续负载下的帧时间与热状态，验证不同档位的稳态表现 |
| 8 | 设备分层、性能预算与线上回归 | 为设备档制定帧时间、长帧比例、峰值内存和启动门槛，在线上指标里区分机型、版本与场景 |

## 双平台取证

| 问题 | Android | iOS |
| --- | --- | --- |
| 某次掉帧卡在哪里 | 系统 trace 查看线程调度及设备可用的 GPU／显示轨道。［1］ | Instruments 的 Game Performance 模板关联线程与 Metal 轨道。［2］ |
| 切场景为何出现内存高峰或终止 | 联合引擎快照与系统进程内存指标。［3］ | Instruments 检查分配与峰值，结合 jetsam 报告核对系统终止。［4］ |
| 玩久后何时开始掉帧 | 持续采样并关联 ADPF 支持的热状态或热裕量。［5］ | 持续采样并关联系统热状态和设备可采集的功耗数据。［2］ |
| 发布后哪些设备退化 | Android Vitals 慢会话，按设备及版本查看。［6］ | MetricKit 提供设备侧指标与诊断，配合场景级采样定位。［7］ |

实验记录保留设备和系统、包版本、图形 API、刷新模式、目标帧率、画质、热状态和复现步骤。每轮只改变一个变量，并用相同动作前后复测。

## 参考链接

- ［1］Google，Android Performance Analyzer。[Record a system trace](https://developer.android.com/android-performance-analyzer/run)
- ［2］Apple，Instruments 的 Game Performance 模板与 Metal 追踪。[Analyzing the performance of your Metal app](https://developer.apple.com/documentation/xcode/analyzing-the-performance-of-your-metal-app/)
- ［3］Google，Android 游戏进程内存管理。[About memory management](https://developer.android.com/games/optimize/memory-overview)
- ［4］Apple，内存压力下的系统终止报告。[Identifying high-memory use with jetsam event reports](https://developer.apple.com/documentation/xcode/identifying-high-memory-use-with-jetsam-event-reports)
- ［5］Google，Android 热与 CPU 性能管理。[Optimize thermal and CPU performance with ADPF](https://developer.android.com/games/optimize/adpf)
- ［6］Google，Android Vitals 慢会话口径。[Slow Sessions](https://developer.android.com/games/optimize/vitals/slow-session)
- ［7］Apple，设备指标与诊断负载。[MetricKit](https://developer.apple.com/documentation/metrickit)
