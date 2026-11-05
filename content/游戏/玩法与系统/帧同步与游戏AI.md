---
title: 帧同步与游戏AI
tags:
  - 游戏
  - 帧同步
  - 网络
  - AI
description: 锁定帧同步、定点数与客户端预测等概念综述；强调确定性与排查方法
status: reviewed
confidence: 0.7
visibility: public
last_curated: 2026-10-30
source_count: 7
---

## 结论

- **帧同步（lockstep）**核心是全端同一输入序列 + 同一逻辑帧结果；浮点与随机数是最大敌人，常用**定点数**与确定性随机。
- 快节奏 FPS/TPS 更常见的是 **客户端预测 + 服务器调和 + 延迟补偿**（状态同步族），不要和 lockstep 混为一谈。
- 行为树/状态机属于本地 AI 决策层，可与网络模型正交。

## 帧同步要点

1. 输入收集 → 帧广播 → 统一 tick；断线重连要能追帧或快照。
2. 定点数（含大整数方案）隔离平台浮点差异；物理若用引擎浮点物理，需评估是否放弃严格 lockstep。
3. 调试：记录每帧输入哈希与关键状态哈希，定位首个分叉帧。

## 状态同步对照

- Valve 延迟补偿、Gabriel Gambetta 的预测/调和系列，适合理解「手感 vs 权威」。
- 选择依据：人数、房间时长、是否要录像校验、主机性能。

## AI / 玩法

- 行为树、GOAP、简单效用 AI：先保证**可数据配置**与调试可视化，再谈炫技。
- 加权随机、掉落：独立成纯函数便于单测（参见个人「加权算法」笔记中的思路）。

## 加权随机与行为树（摘要）

- 权重随机：先归一化或前缀和，再掷点；注意权重为 0/负值与整数溢出。
- 行为树：组合节点（Sequence/Selector）与装饰节点分离；黑板数据避免全局可变大泥球。
- AI 与帧同步同场时，决策输入必须纳入帧输入或由权威端下发，禁止各端本地乱滚随机。

## MyNotes 精读（多人网络资料索引）

- [MultiplayerNetworkingResources](https://github.com/0xFA11/MultiplayerNetworkingResources) 汇总了预测、延迟补偿、插值、对账等网络同步资料，适合按主题深入。正文结论仍以本页的帧同步和状态同步对比为主。

## 参考链接

### 经典文章

- [Latency Compensating Methods (Valve)](https://developer.valvesoftware.com/wiki/Latency_Compensating_Methods_in_Client/Server_In-game_Protocol_Design_and_Optimization)
- [Fast-Paced Multiplayer (Gabriel Gambetta)](https://www.gabrielgambetta.com/client-server-game-architecture.html)

### 补充阅读

- [[设计模式与客户端架构]] · [[热更新与版本策略]] · [[网络与代理]]