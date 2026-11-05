---
title: C-CSharp-CPP参考
tags:
  - 计算机
  - C
  - CSharp
  - CPP
description: C / C# / C++ 学习导航枢纽；详细实践见各语言专题，本页不再堆链接清单
status: reviewed
confidence: 0.7
visibility: public
last_curated: 2026-10-29
source_count: 4
---

## 结论

- 本页是**语言枢纽**，不是 API 百科。C# 与 C++ 的实践摘要见 [[CSharp实践要点]]、[[CPP实践要点]]。
- 游戏客户端主程常见组合：**C#（Unity）+ C++（原生插件/Unreal）**；先分清托管/非托管边界与生命周期。
- 旧版「数百条 CSDN 链接清单」已淘汰；需要官方 API 时直接查 Microsoft / cppreference。

## 怎么选

| 需求 | 更合适 |
|------|--------|
| Unity 玩法与工具链 | C# |
| UE 游戏代码 / 引擎插件 | C++ |
| 极致性能原生模块、中间件 | C/C++ |
| 快速脚本胶水 | 视宿主：Lua/Python 等见 [[编程语言]] |

## 跨语言注意

1. C# ↔ 原生：P/Invoke、回调约定、谁分配谁释放。
2. 编码：源文件与运行时默认编码不一致会导致「偶发乱码」（见 [[算法与计算机基础]] 字符编码）。
3. 未核实的第三方博客片段不要当规范；以官方文档为准。

## 参考链接

### 官方文档

- [C# language reference](https://learn.microsoft.com/dotnet/csharp/)
- [cppreference](https://en.cppreference.com/w/)
- [C language (Microsoft)](https://learn.microsoft.com/cpp/c-language/)

### 补充阅读

- [[CSharp实践要点]] · [[CPP实践要点]] · [[编程语言]]