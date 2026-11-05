---
title: Python实践要点
tags:
  - 计算机
  - Python
description: Python 做工具脚本/导出时的实践摘要
status: draft
confidence: 0.5
visibility: public
last_curated: 2026-10-29
source_count: 2
---

## 结论

- 用 venv 隔离；`ModuleNotFoundError` 优先查解释器是否点错环境。
- 版本间小差异也可能改行为，CI 钉版本。
- 处理 Unity YAML/工程文件时，用明确依赖库并写幂等脚本；打包 exe 注意隐藏导入。

## 参考链接

### 官方文档

- [Python docs](https://docs.python.org/3/)

### 补充阅读

- [[编程语言]] · [[DevOps常用工具链]]
