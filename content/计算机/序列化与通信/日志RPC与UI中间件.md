---
title: 日志RPC与UI中间件
tags:
  - 计算机
  - 中间件
  - 日志
  - RPC
description: NLog、RPC（Thrift 等）、FairyGUI/i2 等公开层选型注意（不含公司 SDK 细节）
status: draft
confidence: 0.5
visibility: public
last_curated: 2026-12-08
source_count: 6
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
- 无参调用传 `new jvalue[0]`，避免异常退出。
- 公司渠道 SDK 文档与密钥只放 `private/`。

## TCP 消息成帧与重连后的请求归属

TCP 传递有序字节流。一次 `Read` 可能只返回半条应用消息，也可能返回几条消息连在一起的数据。RPC 层必须自己定义消息边界，例如固定长度头携带载荷字节数，随后读取指定长度的数据。

1. 先累计头部字节，再按约定的字节序解析长度。对于超过协议上限的长度，停止处理该连接，避免为异常消息分配过大的缓冲区。
2. 等完整载荷到齐后才反序列化。留在缓冲区的后续字节交给下一条消息解析。读到流结束且仍存在不完整消息时，把它记为传输中断。
3. 在一个连接内按请求标识分派回包。重连建立新一代会话，旧会话的迟到结果根据业务定义丢弃或对账。

发送端超时不等于服务器没有执行。对扣减库存、领取奖励等有副作用的请求，业务层要定义重复请求行为，必要时用业务幂等标识核对实际执行结果。连接重试只负责恢复通信。

验收可把同一份编码数据拆成多个不同长度的输入，也可以把两条消息拼在一个缓冲区。解析器应输出完全相同的消息序列。另用超长头、不完整连接和重连后旧回包验证失败状态与资源释放。

## 参考链接

### 开源 / 文档

- [NLog](https://nlog-project.org/)
- [Apache Thrift](https://thrift.apache.org/)

### 补充阅读

- [[配表与序列化选型]] · [[移动端接入与平台问题]] · [[Unity-框架与工具]]
- [RFC 9293：TCP 字节流语义](https://www.rfc-editor.org/rfc/rfc9293.html)
