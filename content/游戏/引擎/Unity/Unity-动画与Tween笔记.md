---
title: Unity-动画与Tween笔记
tags:
  - 游戏
  - Unity
  - 动画
  - DOTween
description: Animator/Timeline 与 DOTween 实践摘要（提炼自个人学习稿）
status: reviewed
confidence: 0.65
visibility: public
last_curated: 2026-12-09
source_count: 7
---

## 结论

- **状态机动画**（Animator）管角色/UI 状态切换；**补间**（DOTween 等）管一次性位移/淡入。不要两套系统抢同一属性。
- DOTween 默认 Ease 往往不是匀速；表现「末段卡住」先查曲线，而不是先怪卡顿。
- 每次重播前 Kill 旧 tween；闭包捕获值类型/外部引用是常见泄漏与错乱来源。

## Animator

1. Has Exit Time：需要播完再切就勾选；任意时刻可打断则关掉。
2. ool vs 	rigger：来回都要条件用 bool；单向脉冲用 trigger。
3. 资源或绑定变更后注意 Animator.Rebind() 时机。

## DOTween

1. Sequence：单段时长取 Append/Join 中最长；AppendCallback 会推迟 Join。
2. 音量等参数也可 tween；注意与音频中间件生命周期一致。
3. 与 UniTask 组合时确认包宏与取消令牌。

## Timeline / Playable

- 过场与编排优先 Timeline；运行时动态拼装再评估 Playable API。
- 第三方可视化状态工具（如 PlayMaker）仅作原型，正式项目慎用黑盒。

## GeekTime R4（粒子 TimeScale / Mask）

### Particle 边角（存疑项，需本机复测）

- `timeScale == 0` 时，即使 Unscaled 模式，**单粒子**发射器可能仍不播；大于 1 的粒子数 + 间隔可绕过（标 draft，按版本验证）。
- 粒子在 UI Mask 下遮罩阈值异常时，先查画布/分辨率与 Mask 组件，再查材质。

## MyNotes 精读（DOTween 入口）

- DOTween 免费版来自官网或 GitHub（Demigiant/dotween），Pro 版通过 Asset Store 购买。
- 调缓动曲线可对照 [easings.net](https://easings.net/) 的可视化。团队统一常用 Ease，避免每个界面各调一套。

## 让动作控制与过场绑定各有所有者

用两个简单对象走完整流程。给角色一个含待机与移动的 Animator Controller，测试同帧切换参数、主动从头播放以及暂停状态下的更新时间。用 Timeline 在另一对象上组成两段镜头，分别验证片段重叠、暂停恢复和播完后应保留的值。把同一 Timeline 资产挂到两个不同场景对象上，检查每个 PlayableDirector 的轨道绑定。

定位切换异常时，分别记录层、当前状态、下一状态和过渡是否活动。Avatar Mask、同步层和权重会改变混合结果，先单独关闭其中一个条件再比对。只有明确需要重新绑定全部属性时才调用 Rebind，普通跳到起点可从正确的状态、层和归一化时间明确发起。

补间曲线影响进度随时间的变化。若从固定起点到终点必须匀速，显式选线性缓动并核对等时间点的位移。对象在补间中被回收时，只停止这轮持有的补间，再刷新新一轮初始值。验收开启、取消、复用和切场景四种路径，确认上一次完成回调不会改写本轮状态。

## 为骨骼数据导出准备可重复的验收样例

把一个自己拥有或明确允许使用的角色分成少量不重叠部件。在源工程里保存关节点、旋转轴、槽位顺序和两段动作。分别导出骨骼数据、图集描述和纹理。用目标运行时导入，检查版本匹配、引用完整、附件命名，以及跳到动画中间后重播是否一致。替换皮肤和缩放时，再记录部件有无错层、旋转轴有无偏移。

从序列帧反推骨骼时，成图已经合成了遮挡、层次和变形，多个骨骼解都可能画出接近的结果。可以先把帧序列作为一组附件播放来验证时序，再独立测试是否能恢复可编辑的关节与约束。需要后续人工修改时，至少验收带遮挡和侧身的几帧，而非只看首帧是否像原图。内容与插件允许的使用范围也应跟样例一起记录。

## 参考链接

### 官方文档

- [Animation](https://docs.unity3d.com/Manual/AnimationSection.html)
- [DOTween](http://dotween.demigiant.com/)

### 补充阅读

- [[Unity-UI与优化]] · [[Unity-框架与工具]] · [[Unity-知识索引]]
- [Unity PlayableDirector API](https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Playables.PlayableDirector.html)
- [Spine 编辑器与运行时支持版本](https://esotericsoftware.com/spine-versioning)
