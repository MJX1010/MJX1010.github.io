---
title: CSharp实践要点
tags:
  - 计算机
  - CSharp
  - 异步
description: C# 在游戏与工具开发中的实践要点：异步、线程、风格与互操作（提炼自个人学习稿）
status: reviewed
confidence: 0.7
visibility: public
last_curated: 2026-10-30
source_count: 8
---

## 结论

- 新代码优先 **async/await + 取消令牌**；避免 `Thread.Abort` 一类已过时暴力停线程手段。
- Unity 主线程约束模型下：CPU 重活进 Job/线程，回主线程再碰引擎 API。
- 风格与可空引用注解能显著降 NRE；团队用 `.editorconfig` / 分析器统一。

## 并发与异步

1. `Interlocked` / `volatile` / `lock` 语义不同：计数器用 `Interlocked`，复合不变量用 `lock`。
2. 后台线程可被进程退出回收；不要假设「fire-and-forget」一定跑完。
3. 停止任务：协作式 `CancellationToken`，不要依赖 Abort。
4. 同步上下文：库代码用 `ConfigureAwait(false)`（纯类库）；UI/Unity 需回主上下文时显式切换。

## 语言与风格

- 记录类型、模式匹配、Span 等现代特性按目标框架启用（注意 Unity 所绑定的 C# 版本）。
- 闭包捕获循环变量、意外延长生命周期是常见坑。
- 与 Python/原生互调时，先定数据所有权与异常边界。

## GeekTime 精读补充（闭包/规范）

## 闭包与事件

- 移除事件要同时匹配**同一实例 + 同一方法委托**；lambda/闭包每次可能生成新委托实例，导致 `-=` 失败。
- 循环变量被多个闭包共享时，结果会变成「最后一次循环值」；为每次迭代复制局部变量。
- 闭包会延长捕获对象生命周期，UI/事件里尤其小心。

## 风格与动态编译

- 团队规范：列宽、空行、命名前缀统一进 `.editorconfig`，比口头约定有效。
- `CSharpCodeProvider` 动态编译在 .NET Core/.NET 5+ 不可用，改走 Roslyn。

## 扩展阅读落点

- 更大的 API 笔记仍留在 GeekTime 手稿；公开区只保留可复核结论。

## GeekTime R3（动态编译 / Roslyn）

### 动态编译选型

- 旧路：`CSharpCodeProvider` + `CompileAssemblyFromSource`（**仅 .NET Framework**；在 .NET Core / .NET 5+ 已不可用）。
- 新路：使用 **Roslyn**（`Microsoft.CodeAnalysis.CSharp`）做内存编译与诊断；官方文档与 NuGet 为准。
- 模式：引用必要程序集 → 编译到内存 → 反射调用；必须处理 `Diagnostics`/`Errors`，失败要有可读日志。
- 安全：动态执行等价于「可执行用户/配置代码」——默认仅信任源；游戏热更另见热更专题，勿与任意字符串求值混用。

## GeekTime R4（测试 / 泛型 / dotnet / 基准）

### 单元测试入口

- 常用：**NUnit** / **xUnit** + `dotnet test`；以微软文档与官方 samples 为准搭最小工程。

### 泛型要点

- 分清泛型类 / 方法 / 接口；注意静态泛型方法的类型实参；继承链里可用泛型约束让「功能父类」调用到具体子类重写。
- 协变/逆变只在接口/委托场景需要时再深入，避免过早抽象。

### `global.json` 与 SDK

- `global.json` 放在项目或其父目录才生效，不是机器全局开关。
- `rollForward`（如 `latestMajor` / `latestMinor`）控制找不到精确版本时的策略；改完用 `dotnet --info` / `--list-sdks` 验证。

### 基准与 JSON

- 热路径对比可用 **BenchmarkDotNet**（官方文档）。
- JSON 解析失败要有完整日志；业务回调样例中的渠道/项目名不进公开笔记。

## 参考链接

### 官方文档

- [Asynchronous programming](https://learn.microsoft.com/dotnet/csharp/asynchronous-programming/)
- [Thread-safe collections & Interlocked](https://learn.microsoft.com/dotnet/api/system.threading.interlocked)

### 补充阅读

- [[C-CSharp-CPP参考]] · [[CPP实践要点]] · [[Unity-框架与工具]]