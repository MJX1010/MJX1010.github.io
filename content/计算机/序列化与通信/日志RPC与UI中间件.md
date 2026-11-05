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
last_curated: 2026-10-29
source_count: 5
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

## 参考链接

### 开源 / 文档

- [NLog](https://nlog-project.org/)
- [Apache Thrift](https://thrift.apache.org/)

### 补充阅读

- [[配表与序列化选型]] · [[移动端接入与平台问题]] · [[Unity-框架与工具]]
