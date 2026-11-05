---
title: CPP实践要点
tags:
  - 计算机
  - CPP
description: C++ 实践摘要：生命周期、模板与常见踩坑（提炼自个人学习稿，非标准全文）
status: draft
confidence: 0.5
visibility: public
last_curated: 2026-10-30
source_count: 7
---

> [!note]  
> 条目来自个人笔记提炼，未对 C++20/23 全特性复核，故 draft + 0.5。

## 结论

- 优先用 **RAII**（`unique_ptr`/`shared_ptr`/容器）管理资源；裸 `new/delete` 是审查重点。
- 野指针、重复释放、跨 DLL 堆不匹配，是崩溃三大来源。
- 模板错误信息可读性差：先缩小复现，再查概念约束（若可用）。

## 踩坑清单

1. 悬空引用/迭代器失效（容器 reallocation）。
2. 未定义行为：有符号溢出、严格别名、数据竞争。
3. 头文件依赖过重 → 编译慢；用前置声明与 Pimpl 控边界。
4. 与 C#/引擎互操作：调用约定、结构对齐、异常不能跨语言边界乱抛。

## 编译与工具

- 固定工具链版本；警告当错误（`/WX` 或 `-Werror`）在核心库值得做。
- Sanitizer（ASan/UBSan）优先于「上线后再猜」。

## GeekTime 精读补充（编译/模板）

## 编译工具链补充

- 分清编译与汇编阶段；Linux 常用 gcc/clang 工具链，Windows 常用 MSVC，macOS 随 Xcode CLI。
- 模板：静态函数模板实现放在类外，且类外定义不要再写 `static`。
- 跨平台依赖先核对最低版本与系统包，再写业务。

## GeekTime R3（踩坑：野指针 / 泄漏 / 优先级）

### 生命周期

- 工厂 `Create*` 必须配对 `Destroy*`；容器/对象池里残留已 `delete` 的指针 = 野指针。
- 引擎「停止 Play 不跑原生析构」类场景（如部分 UE 非 UObject）要在明确的 Shutdown 钩子里统一释放。

### 内存泄漏检查清单

- 成员指针在析构释放；`vector<T*>` 清除前先释放所指；赋值前考虑旧块；异常/`return` 多路径都要释放。
- `new[]` 配 `delete[]`；基类删除派生对象时用**虚析构**；单例提供 `DestroyInstance` 或智能指针，便于泄漏工具收敛噪声。

### 运算符

- `&&` 优先于 `||`，但求值仍可能短路；不要靠「感觉」判断副作用表达式顺序。

## GeekTime R4（Boost / STL map）

### Boost 选型

- 需要跨平台工具库时可评估 Boost；安装后把 include 路径配进 IDE（VS 附加包含目录 / VS Code `includePath`）。
- 版本与编译器 ABI 要对齐；能用标准库（C++17/20）覆盖的能力优先标准库。

### `std::map` 查找注意

- 直接 `m[key]` 在 key 不存在时会**插入默认 value**；先用 `count`/`find`/`contains`（C++20）判断。
- 关联容器与序列容器选型按查找/有序需求，避免无脑 `map`。

## 参考链接

### 官方文档

- [cppreference](https://en.cppreference.com/w/)
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines)

### 补充阅读

- [[C-CSharp-CPP参考]] · [[UE-C++与蓝图]]