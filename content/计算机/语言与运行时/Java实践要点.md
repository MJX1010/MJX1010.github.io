---
title: Java实践要点
tags:
  - 计算机
  - Java
description: JVM/JIT 与工具链选择摘要（Android/桌面脚本向）
status: draft
confidence: 0.5
visibility: public
last_curated: 2026-10-30
source_count: 3
---

## 结论

- 热路径最终多由 **JIT** 编译执行；解释执行与编译执行是两阶段，冷启动与峰值性能不同。
- `char` 与 `String` 语义不同；文本处理优先明确编码。
- 本机可并存多套 JDK；**项目钉版本**（IDE/ANDROID_JAVA_HOME/CI 一致）。具体机器路径与公司环境不进公开库。

## GeekTime R4（JDK 选型 / API 注意）

### JDK vs JRE / 发行版

- 开发需要 **JDK**（含编译器等）；JRE 偏运行。优先选有持续安全更新的 OpenJDK 发行版（Temurin/Corretto/等），版本与 Android/构建工具矩阵对齐。
- 环境变量只记原则：`JAVA_HOME` + `PATH` 含 `%JAVA_HOME%\bin`；**本机绝对路径不公开**。

### API 边角

- 反射：注意缓存与 `isAssignableFrom` vs `instanceof`；`equals` 覆写要成对。
- 泛型边界：多重 `extends` 时类约束须写在第一位。

## 参考链接

### 补充阅读

- [[编程语言]] · [[移动端接入与平台问题]] · [[DevOps常用工具链]]
