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
last_curated: 2026-12-09
source_count: 14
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

## 把异步请求限制在界面生命周期内

SDK 的事件回调和 Unity PlayerLoop 处于不同的调度环境。先确定回调线程，再决定状态在哪里更新。后台线程可以解析字节、创建普通数据快照。视图、引擎对象和由主线程持有的容器，只交给主线程更新。C# 的 `async` 不负责切换线程，`await` 的续体位置取决于调用时捕获的上下文和被等待的操作。

### 取消与请求顺序

界面 A 发出请求后被关闭，界面 B 随后打开。同一控制器仍可能收到 A 的迟到回包。取消令牌用于通知请求停止，序号用于判断回包是否仍属于当前界面。两者分别覆盖不同的故障。

```csharp
private int generation;

async Task RefreshAsync(CancellationToken lifetime)
{
    int current = ++generation;
    var snapshot = await LoadSnapshotAsync(lifetime);
    if (lifetime.IsCancellationRequested || current != generation)
        return;

    ApplySnapshot(snapshot);
}
```

此伪代码要求从主线程调用 `RefreshAsync`，异步续体也回到主线程。若接入的是任意线程上的 SDK 回调，应在入口把快照投递给主线程，再在主线程比较序号和更新 UI。界面关闭时取消本次生命周期，避免通过闭包持有可被复用的旧视图。

### 验证并发错误

- 人为延迟第一条请求，让第二条先返回。最终界面应展示第二条请求的数据。
- 在请求完成前关闭界面。确认迟到回包没有触发引擎 API 或重开旧界面。
- 分别触发取消和请求失败。取消用于结束当前操作，真实故障应保留诊断信息。消费端应等待任务或有明确的异常处理入口。
- 对高频消息只安排一次主线程处理，从队列读取需要的快照。分开记录每帧处理量和单次回调耗时，检查拥堵发生在哪一层。

## 确认 Source Generator 是否真正参与了编译

代码生成器读取编译输入，在编译期间生成附加的 C# 源码。排查时把调用链拆成「生成器被编译器加载」「所需输入进入生成器」「生成源码参与目标程序集编译」三步。

- 准备独立的最小输入，例如一个带标记的 `partial` 类型。确认生成文件的命名空间、类型名和可见性与待补充类型吻合。
- 同时检查 IDE 和命令行的编译结果。IDE 可跳转只说明设计时看到符号，目标程序集仍应由独立构建验证。
- 如果升级编译器或 Unity 版本后生成消失，比较分析器引用、生成器支持的编译器 API 和目标构建环境。将「生成源没有产生」与「产生了错误源码」分别定位。
- 修改输入后再构建，检查旧生成定义是否消失。输入无变化时生成内容应可重复，避免本机路径或时间戳引起无关差异。

代码生成器会在开发或构建环境中执行。登记依赖的实际来源，并用版本锁定和构建结果证明目标工程使用了预期生成器。

## 用局部副本和明确解绑控制回调

Lambda 捕获的是变量。循环里安排延后执行的回调时，如果每段回调都读取同一个计数器，它们可能在循环结束后看到相同的值。需要保存每轮位置时，为本轮创建局部副本。

```csharp
var actions = new List<Func<int>>();
for (int i = 0; i < 3; i++)
{
    int current = i;
    actions.Add(() => current);
}
```

在循环结束后调用这三个函数，应依次得到 0、1、2。复用控件的事件监听还需要对应的解绑。登记监听时保留用于订阅的委托或绑定句柄。解绑后模拟一次旧事件，确认它不会更新新条目。

## 区分可见性和原子更新

`total++` 由读取、计算和写回组成。多个线程并行执行时，两个线程可能读到同一个旧值，然后都写回同一个增量。对字段使用 `volatile` 无法把这三个动作变成一项原子操作。

```csharp
int total = 0;
Parallel.For(0, 2000, _ => Interlocked.Increment(ref total));
```

等并行循环返回后，此例的结果应为 2000。如果业务要求同时更新计数和另外几个字段，并保持它们成组一致，需要用同一把锁或选用明确的同步结构保护整个不变式。单个原子计数器只能保证该字段操作的原子性。一次测试中普通 `++` 恰好得到了期望结果，也不能证明它适用于多线程。

[Microsoft Learn：Interlocked.Increment 的原子行为](https://learn.microsoft.com/en-us/dotnet/api/system.threading.interlocked.increment)

## 用枚举接口共享只读遍历能力

如果方法只需要读一组引用类型的数据，并逐项枚举，可以使用 `IEnumerable<T>`。它支持协变，例如把字符串序列交给只需要对象序列的读取方。

```csharp
IEnumerable<string> names = new List<string> { "sample" };
IEnumerable<object> items = names;
```

可修改的容器还多了一条写入契约。把 `List<string>` 当作 `List<object>` 暴露，将让调用方尝试加入非字符串值，因此这种转换不成立。需要改变容器内容时应保留原本的元素类型，或者新建一个以目标元素类型保存数据的容器。

测试应分别覆盖只读取现有对象、按泛型约束创建对象以及多种派生类型传入的输入。泛型约束限制可用的类型和操作。运行时实际调用哪个虚方法，仍由具体对象和函数分派规则决定。

[Microsoft Learn：泛型中的协变和逆变](https://learn.microsoft.com/en-us/dotnet/standard/generics/covariance-and-contravariance)

## 分清项目框架和 SDK 版本

`TargetFramework` 定义项目按哪个目标框架编译。`global.json` 决定 CLI 可以选择哪些已安装的 SDK。一个较新的 SDK 可以构建较旧框架的项目，但目标框架引用程序集和运行环境要分别核对。

```json
{
  "sdk": {
    "version": "8.0.100",
    "rollForward": "latestFeature",
    "allowPrerelease": false
  }
}
```

选择 `latestFeature` 时，SDK 仍限定在 8.0 范围内，并可使用符合要求的更高功能区段和补丁。把配置放在方案根后，从该目录执行 `dotnet --list-sdks` 和 `dotnet --version`，再执行 `dotnet build`。在其他目录使用绝对项目路径启动时，CLI 和 MSBuild 解析器的起点可能不同。诊断时记录工作目录和方案位置。

遇到 `MSB3644` 时，核对对应 .NET Framework 的引用程序集和开发人员目标包。运行时和原项目需要的目标包分别安装。不要为通过构建直接把旧项目的目标框架改成当前 SDK 版本。

## 用最小用例验证捕获与协作取消

闭包捕获局部变量。在 for 循环外层只存在一个循环变量，延后执行多个回调时可能都读到迭代结束后的值。每次迭代先保存局部副本，再由回调捕获。取消后台任务时，传入 CancellationToken，由任务在可取消操作或安全边界观察。取消请求成功只表示已发出请求，调用者还要等待任务结束并确认结果。

```csharp
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

var deferred = new List<Func<int>>();
for (int i = 0; i < 3; i++) {
    int item = i;
    deferred.Add(() => item);
}
if (!deferred.Select(f => f()).SequenceEqual(new[] { 0, 1, 2 }))
    throw new InvalidOperationException("Wrong capture");

using var cancellation = new CancellationTokenSource();
var work = Task.Delay(Timeout.Infinite, cancellation.Token);
cancellation.Cancel();
try {
    await work;
    throw new InvalidOperationException("Expected cancellation");
}
catch (OperationCanceledException) when (cancellation.IsCancellationRequested) {
    Console.WriteLine("capture and cancellation verified");
}
```

用 .NET 8 控制台运行，应输出 capture and cancellation verified。此样例的等待由 CancellationToken 打断。在真实任务中测试正常完成、进入等待后取消和关闭时重复取消。事件解绑应复用订阅时的委托，避免重新构造一个看起来相同的匿名回调。

C# 的 volatile 读写语义不能把读、加一、写回合成单次原子操作。单个计数用 Interlocked 等原语，多个字段有共同不变量时用同一同步范围。早期 .NET Framework 中强制中断线程的做法不能当作现代 .NET 的可移植取消流程。

## 把生成器输入和诊断做成可对照的测试

在测试项目声明一份很小的附加输入。它应只含一个名称、一个整数和一个可选项。验证正确输入生成可编译源码，缺字段产生明确诊断，文件名与声明范围一致。附加输入是编译器提供的读取通道，修改它不等于直接修改任意文件。

使用增量生成器时，尽量让输入和值具有可比较的结构。改一个输入文件应只影响依赖它的输出。用两次相同构建确认源码内容稳定，再只改一个字段核对差异。生成器应固定输入和输出语义。编译宿主加载失败时，分别检查生成器的目标框架、所需的 Roslyn API 与实际宿主，避免误以为应用项目能编译就说明生成插件也能运行。

## 核对查键、舍入和时间往返的契约

技术标识或协议关键字用明确的 StringComparison 和 StringComparer。用于展示的排序独立按所需文化处理。字典比较规则在构造时确定，同一个业务键不要在两个路径中使用不同比较规则。TryGetValue 的返回值表示键是否存在。对于允许空值的字典，存在且值为 null 与键不存在是两种状态。给查找得到的局部变量赋值也不会自动写回字典。

```csharp
using System;
using System.Collections.Generic;
using System.Globalization;

var labels = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase)
{
    ["READY"] = null
};
if (!labels.TryGetValue("ready", out var ready) || ready is not null)
    throw new InvalidOperationException("Expected a present key with null value");
if (labels.TryGetValue("unknown", out _) || labels.Count != 1)
    throw new InvalidOperationException("Lookups must not add a missing key");

if (decimal.Round(2.5m, 0, MidpointRounding.ToEven) != 2 ||
    decimal.Round(2.5m, 0, MidpointRounding.AwayFromZero) != 3)
    throw new InvalidOperationException("Unexpected rounding");

var source = DateTimeOffset.FromUnixTimeSeconds(1700000000);
var encoded = source.ToString("O", CultureInfo.InvariantCulture);
if (DateTimeOffset.ParseExact(encoded, "O", CultureInfo.InvariantCulture) != source)
    throw new InvalidOperationException("Time round trip failed");

Console.WriteLine("collections, rounding and time verified");
```

用 .NET 8 控制台运行。回归时加入重复键、大小写规则、两种舍入、自带偏移与 UTC 展示。用 DateTimeOffset 表达瞬时与偏移，签约时再确定时间单位和精度。若业务规定小数精确位数，要用符合格式的类型和明确舍入规则。

旧版 CSharpCodeProvider 动态编译示例依赖当时的运行时与工具链。跨框架迁移时，先确认目标框架支持的编译器入口与引用程序集，构建固定小程序收集诊断。只做数据表达的需求优先考虑配置、预生成或定向转换。脚本输入和生成程序集的来源需要清楚可回查。

## 参考链接

### 官方文档

- [Asynchronous programming](https://learn.microsoft.com/dotnet/csharp/asynchronous-programming/)
- [Thread-safe collections & Interlocked](https://learn.microsoft.com/dotnet/api/system.threading.interlocked)

### 补充阅读

- [[C-CSharp-CPP参考]] · [[CPP实践要点]] · [[Unity-框架与工具]]
- [Microsoft Learn：C# 异步编程](https://learn.microsoft.com/en-us/dotnet/csharp/asynchronous-programming/)
- [Microsoft Learn：Roslyn 编译器平台](https://learn.microsoft.com/en-us/dotnet/csharp/roslyn-sdk/)
- [Microsoft Learn：global.json SDK 解析规则](https://learn.microsoft.com/dotnet/core/tools/global-json)
- [.NET 协作取消文档](https://learn.microsoft.com/dotnet/standard/threading/cancellation-in-managed-threads)
- [Roslyn 增量源生成器文档](https://github.com/dotnet/roslyn/blob/main/docs/features/incremental-generators.md)
- [Microsoft 的字符串比较实践](https://learn.microsoft.com/dotnet/standard/base-types/best-practices-strings)
