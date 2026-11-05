---
title: C实践要点
tags:
  - 计算机
  - C
description: C 语言声明与指针基础摘要（服务原生互操作）
status: draft
confidence: 0.5
visibility: public
last_curated: 2026-10-29
source_count: 1
---

## 结论

- 读懂声明语法（指针/数组/函数指针）再写 JNI/原生插件。
- 函数参数里 `int a[]` 与 `int *a` 在多数场景等价传递首元素指针；数组边界仍由调用约定保证。
- 32/64 位数据模型差异会影响结构体对齐与 `long` 宽度。

## 参考链接

### 补充阅读

- [[C-CSharp-CPP参考]] · [[CPP实践要点]] · [[日志RPC与UI中间件]]
