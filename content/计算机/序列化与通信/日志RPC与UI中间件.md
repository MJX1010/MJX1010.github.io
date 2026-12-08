---
title: 日志RPC与UI中间件
tags:
  - 计算机
  - 中间件
  - 日志
  - RPC
description: NLog、RPC（Thrift 等）、FairyGUI/i2 等公开层选型注意（不含公司 SDK 细节）
status: reviewed
confidence: 0.8
visibility: public
last_curated: 2026-12-09
source_count: 9
---

> 来自个人框架笔记提炼；未对最新包版本全量复核。

## 日志（NLog）

- 用配置文件区分 target：控制台、文件、**stderr**（便于 CI 标红）。
- 级别与规则分离；密钥/令牌禁止写入日志。

## RPC

- IDL 先定契约再生成 Server/Client（如 Apache Thrift 一类）。
- 版本兼容与超时/重试策略比「选哪个框架」更重要。

## UI / 本地化中间件

- **FairyGUI**：源手稿几乎为空，仅作「可选 UI 中间件」占位；选型前自行评估授权与 UGUI 对比。
- **i2Localization**：打包后处理可能改写应用名；Term 未配置时回退 `Application.productName`/`PlayerSettings`。

## SDK 中间件（Unity↔Android）

- JNI：`IntPtr` 用 `IntPtr.Zero` 判空，不要用 `null`。
- 无参调用按使用的 JNI 包装层传递参数，并用实际方法签名验证。
- 公司渠道 SDK 文档与密钥只放 `private/`。

## TCP 消息成帧与重连后的请求归属

TCP 传递有序字节流。一次 `Read` 可能只返回半条应用消息，也可能返回几条消息连在一起的数据。RPC 层必须自己定义消息边界，例如固定长度头携带载荷字节数，随后读取指定长度的数据。

1. 先累计头部字节，再按约定的字节序解析长度。对于超过协议上限的长度，停止处理该连接，避免为异常消息分配过大的缓冲区。
2. 等完整载荷到齐后才反序列化。留在缓冲区的后续字节交给下一条消息解析。读到流结束且仍存在不完整消息时，把它记为传输中断。
3. 在一个连接内按请求标识分派回包。重连建立新一代会话，旧会话的迟到结果根据业务定义丢弃或对账。

发送端超时不等于服务器没有执行。对扣减库存、领取奖励等有副作用的请求，业务层要定义重复请求行为，必要时用业务幂等标识核对实际执行结果。连接重试只负责恢复通信。

验收可把同一份编码数据拆成多个不同长度的输入，也可以把两条消息拼在一个缓冲区。解析器应输出完全相同的消息序列。另用超长头、不完整连接和重连后旧回包验证失败状态与资源释放。

## 把原生 SDK 调用和游戏页面解耦

中间件统一描述调用参数、成功结果、失败原因与取消。业务界面不长期持有原生 SDK 对象，也不依赖具体平台的错误码。将平台差异放到 Android 或 iOS 的适配层，测试时可替换为可控的实现。

异步方法发起时分配请求标识，记录发起方当前生命周期。原生回调到达后先匹配请求标识，再转换为平台无关的结果，并在允许更新界面的线程上消费。关闭界面和销毁适配器分别标记相应生命周期结束。重复回调、迟到回调和 SDK 回调丢失都应有单独的处理路径。

用三个模拟结果校验合同。请求结束前关闭页面，迟到回调只能被记录或丢弃。两次调用异序返回，各自收到正确结果。超时后发出重试，只有符合当前业务请求的一条结果能生效。跨版本适配先判断底包是否提供原生能力，对缺少能力的组合走明确的降级路径。

## 用完整语句和参数做本地化

把界面语句抽成稳定键，例如 `inventory.remaining`。译文含参数时保留整句模板，让各语言可以调整参数顺序、标点和复数形式。只提取词语并在代码里拼接，会让译者无法处理语序和格变化。

例如数量提示可以用 MessageFormat 支持的复数分支表达。用 0、1 和 2 校验当前支持语言的行为。缺失翻译时按明确的回退语言展示，并可以检出漏翻的键。验证占位符的名字和类型，还要检查长文本换行、不同语言标点、字体缺字和文字方向。引号和短线可能是正确译文，是否替换应按语种和位置判断。

## 验证界面词条与安装包应用名称的回退

运行中的游戏界面可以从编辑器语言表取得文本。安装包级名称则由平台从包内资源解析。在 Android 上，可让清单引用应用名的字符串资源，为默认语言提供该资源，再按需提供本地化版本。游戏内翻译切换成功不能代替系统启动器看到正确名称的验证。

准备一个默认名称和一个第二语言译名。安装成包后依次检查默认语言、已翻译语言和未配置语言。未配置语言应能按平台规则找到默认资源，名字既不会显示成未解析的键，也不会因为缺失默认资源而异常。界面正文还要检查占位符是否与语言表合同一致。

需要从历史项目整理语言表时，先验证抽样词条能从来源定位到成包内容，再考虑做完整提取。编辑器面板能读取一份语言源，仅能说明输入可访问，不能证明包内的全部词条已经生成并可使用。

[Android Developers：本地化和默认资源](https://developer.android.com/guide/topics/resources/localization)

## 协议字段和界面输入各自声明数字格式

机器数据按协议约定解释。界面编辑和显示按用户选定的语言与地区处理。例如编辑框在德语环境接受 `1,5`，解析时使用对应文化。发给约定使用小数点的接口前，再使用明确的固定文化与格式编码。

```csharp
var userCulture = CultureInfo.GetCultureInfo("de-DE");
var amount = decimal.Parse("1,5", NumberStyles.AllowDecimalPoint, userCulture);
var wireText = amount.ToString(CultureInfo.InvariantCulture);  // "1.5"
```

分别测试小数点、千位分隔符、负号和非法输入。数字样式决定是否接受分组符等额外形式，不能只替换逗号和点。不要为一个字段改变整个进程或其他模块的默认文化。把输入解析、业务数值和出站格式写成独立的测试项。

[Microsoft Learn：InvariantCulture](https://learn.microsoft.com/en-us/dotnet/api/system.globalization.cultureinfo.invariantculture)

## 用调用合同验收原生桥接参数

为每个原生调用记录目标平台、方法签名、参数个数、可空字段和失败回传。对 JNI 来说，接口可能使用不同的包装层。先核对包装层对无参调用的定义，再用自制函数验证最小输入，不把旧项目的数组传参形式推广到所有绑定。

分别使用无参数、有一个合法参数和类型不匹配三种样本。检查结果与错误都映射到中间件的公开状态，调用方能定位失败发生于参数转换、原生执行还是异步回调。

## 核对日志通道与远程调用失败语义

当 NLog 的两条规则都匹配 Error，且前一规则未停止后续匹配，一条日志可能同时进入 stdout 和 stderr。用一条 Info 和一条 Error，将两个流分别收集，确认采集层是否又做了一次合并。日志读者不能用是否出现 stderr 代替程序退出状态。

异步日志使用有界队列。先在低吞吐验证不会重复，再用短时间高吞吐比较队列饱和时的策略。阻塞写入会增加调用线程延迟，丢弃会减少可诊断线索，扩大队列会增加资源使用。程序正常退出时要按库的方式刷新并验证最后一条日志。

RPC 文件同时决定两端可接受的参数和返回值。用同一份 IDL 和固定生成器编译一个只返回固定字符串的服务，分别跑正常、客户端超时、服务端异常以及旧客户端调用新版服务。重试前明确操作是否幂等。对会改状态的操作，用请求标识和服务端回执防止重试导致重复写入。

## 让消息边界与连接边界各自可验证

TCP 按顺序传递字节流。一次写入可以分成多次读取，多次写入也可被一次读取取回。应用应约定帧边界，例如固定长度头与明确的整数端序。先读取完整头，再验证长度上限，最后读取完整消息。正常断开与半条消息中断需要分别处理。

下例用字节流模拟短读与相邻帧，协议为两个大端长度字节后接负载。它识别干净的流结束、半截头、半截负载和超出上限四种结果。

```python
from io import BytesIO

def exact(stream, count, eof_allowed=False):
    pending = bytearray()
    while len(pending) < count:
        part = stream.read(count - len(pending))
        if not part:
            if eof_allowed and not pending:
                return None
            raise EOFError("incomplete frame")
        pending.extend(part)
    return bytes(pending)

def read_frame(stream, limit=4096):
    header = exact(stream, 2, eof_allowed=True)
    if header is None:
        return None
    length = int.from_bytes(header, "big")
    if length > limit:
        raise ValueError("frame too large")
    return exact(stream, length)

class Fragmented(BytesIO):
    def read(self, count):
        return super().read(min(1, count))

frames = Fragmented(b"\x00\x02hi\x00\x03bye")
assert read_frame(frames) == b"hi"
assert read_frame(frames) == b"bye"
assert read_frame(frames) is None
assert read_frame(BytesIO(b"\x00\x00")) == b""
for sample, expected in ((b"\x00", EOFError), (b"\x00\x02a", EOFError), (b"\x10\x01", ValueError)):
    try:
        read_frame(BytesIO(sample))
    except expected:
        continue
    raise AssertionError("invalid frame accepted")
```

真实连接仍需读写期限、背压和失败清理。重连后应重新验证会话、恢复必要订阅，并确认能否重发上一请求。若业务不能重复执行，应通过服务端识别请求身份或使用明确的查询回执。显示连接建立与业务恢复时分开记录。

## 参考链接

### 开源 / 文档

- [NLog](https://nlog-project.org/)
- [Apache Thrift](https://thrift.apache.org/)

### 补充阅读

- [[配表与序列化选型]] · [[移动端接入与平台问题]] · [[Unity-框架与工具]]
- [RFC 9293：TCP 字节流语义](https://www.rfc-editor.org/rfc/rfc9293.html)
- [ICU 完整消息格式与复数处理](https://unicode-org.github.io/icu/userguide/format_parse/messages/)
- [NLog AsyncWrapper 官方说明](https://github.com/NLog/NLog/wiki/AsyncWrapper-target)
- [RFC 9293 TCP](https://www.rfc-editor.org/rfc/rfc9293.html)
