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
last_curated: 2026-10-30
source_count: 5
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

## 参考链接

### 官方文档

- [Animation](https://docs.unity3d.com/Manual/AnimationSection.html)
- [DOTween](http://dotween.demigiant.com/)

### 补充阅读

- [[Unity-UI与优化]] · [[Unity-框架与工具]] · [[Unity-知识索引]]
