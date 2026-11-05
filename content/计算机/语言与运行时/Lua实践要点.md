---
title: Lua实践要点
tags:
  - 计算机
  - Lua
description: Lua 在游戏热更/嵌入场景的实践摘要
status: draft
confidence: 0.5
visibility: public
last_curated: 2026-10-29
source_count: 2
---

> 提炼自个人 Lua 学习稿，细节未对最新 Lua/宿主版本全量复核。

## 结论

- 热路径优先 **local**；共享模块数据用表字段/`self`，避免文件级 local 被意外共享错乱。
- 与 C++/C# 互调时统一数组下标约定（0/1 基）与内存所有权。
- 全局函数集中模块管理，防止 `_G` 污染。

## 性能

- 减少不必要的表分配与字符串拼接；池化临时表。
- 分析器用宿主提供的 profiler，不要只凭感觉。

## 参考链接

### 官方文档

- [Lua reference manual](https://www.lua.org/manual/5.4/)

### 补充阅读

- [[编程语言]] · [[热更新与版本策略]] · [[UE-C++与蓝图]]
