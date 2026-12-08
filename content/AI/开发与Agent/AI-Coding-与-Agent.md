---
title: AI-Coding-与-Agent
tags:
  - AI
  - Agent
  - MCP
  - 编程
description: AI 编程助手、Agent 与 MCP；含 Unity MCP 选型注意
status: reviewed
confidence: 0.7
visibility: public
last_curated: 2026-12-08
source_count: 8
---

## 结论

- Agent 能提速，但**提交前必须人工审查 diff**；尤其是资源改动与包管理文件。
- **MCP** 把工具（文件系统、浏览器、Unity Editor）以标准协议暴露给模型；只连接可信服务器。
- Unity 侧 MCP 实现有多份社区项目，选型看：维护活跃度、权限模型、是否需开编辑器。

## 使用原则

1. 小步提交；禁止把密钥贴进提示词。
2. 用规则文件（rules/skills）约束仓库内风格，而不是每次口头重复。
3. 对生成代码跑现有测试/Analyzer。

## Unity MCP（公开信息级）

- 典型能力：操作场景、资源、脚本；依赖本地桥接进程。
- 评估仓库时看 License、Issue 响应、是否请求过广文件系统权限。
- 设计类 MCP（蓝湖等）属于设计工作流，与引擎 MCP 分开配置。

## 文档转换

- MarkItDown 等工具适合「文档 → Markdown 供 LLM」；高保真排版另选工具。

## MyNotes 精读（编程工具版图 / Unity MCP 补充）

### 编程助手版图（按形态）

| 形态 | 代表 | 备注 |
|------|------|------|
| AI 原生编辑器 | Cursor、Windsurf、Trae、Zed | 看规则文件、上下文索引和隐私设置 |
| 终端 Agent | Claude Code、Gemini CLI | 适合脚本化；权限要收窄到仓库内 |
| IDE 插件 | Gemini Code Assist（含 JetBrains/Rider 插件）、CodeBuddy、Qodo、Augment | 团队统一一套，避免多插件互相覆盖 |
| 本地 / 自部署模型 | Ollama、Cherry Studio（多模型客户端）、Qwen3-Coder 等开源模型 | 数据不出本机；效果需按任务实测 |

- 第三方「Claude/Gemini 中转站」、Router 拼接他人 Key 的方案，有合规和泄密风险，不推荐，也不在此收录。

### Unity MCP 补充

- 第三种实现路线：[IvanMurzak/Unity-MCP](https://github.com/IvanMurzak/Unity-MCP) 用 TCP 连接，可以连到**已构建运行中的游戏**。能力更强，暴露面也更大，只在开发构建中启用。
- 自研 Unity 包可参考 [Unity-Package-Template](https://github.com/IvanMurzak/Unity-Package-Template) 的结构（package.json、Samples~、测试 asmdef），便于通过 UPM git URL 分发。

## 用证据控制 Agent 的改动范围

先给 Agent 可定位的目标工程、权威输入、验收条件和执行入口。一次任务尽可能围绕一个功能或一次审查。跨多个工程时，先明确调用关系和改动责任，再分派具体文件。

### 分开验证信息和动作

- 调查时先读取实际源文件、配置与运行日志。模型总结可以帮助缩小范围，最终事实要能回到源文件或可复跑命令。
- 修改前判断目标是手写源、配置还是生成结果。修复生成结果上的字段时，应回到生成入口，保留重新生成和比较差异的方法。
- 通过 MCP 连接编辑器或服务时，先核对实例所属工程和可用能力。将只读检查、写入资源、切换运行状态和外部发布分开确认。
- 完成后保存输入版本、改动范围、验证命令和未覆盖场景。截图能说明看到的界面，运行日志和状态断言说明发生的行为，两类证据分别记录。

例如维护 Unity 的配置生成时，以源配置和生成器为权威，先定向重新生成，再核对提交范围。若生成输出夹带其他平台或版本文件，追查输入来源，只保留能解释且已验证的变更。

## Gemini CLI 启动失败时区分三个阶段

先记录实际运行的 CLI 版本与命令来源，再用同版本文档核对安装和认证入口。安装失败、认证失败与已认证服务请求失败需要不同证据。

1. **安装和启动。** 确认包能下载、当前 Shell 能找到期望的可执行文件，并用版本命令证明实际运行的是这一份安装。
2. **认证。** 根据所选登录方式核对该版本的前置条件。检查变量是否已在当前进程中生效时，只记录有无及来源，不输出变量值或完整环境。
3. **服务响应。** 保留发出请求的阶段、状态码和简短错误类型。代理链路、权限不足和服务端限流可能表现得相近，应分别核对。遇到限流按服务响应和配额规则处理。

例如启动成功而交互登录没有回到 CLI 时，先看浏览器授权流程是否结束以及 CLI 最终收到的结果。若换一种认证方式后恢复，也只证明对应请求可用，需要再核实原方式缺少的条件。不要把一个环境的代理、登录和权限配置直接当作通用安装步骤。

## 让输出格式可验收，也给正文留出判断空间

先看谁消费结果。如果输出交给程序读取，先固定必要字段、类型与失败形式，然后用样本验证能否解析和复现。供人阅读的报告可以调整顺序和篇幅，但实际结论、依据和未验证内容仍需要明确出现。

| 消费方 | 样例 | 验收 |
| --- | --- | --- |
| 自动化程序 | 检查结果包含布尔状态和问题列表 | 成功、无结果、输入损坏三种样本能区分，输出可被目标解析器读取 |
| 项目成员 | 审查报告先给结论，证据随后 | 能找到影响范围与验证结果，需要追查时可以定位来源 |

例如检查工具接受一份配置。合法输入输出空问题列表，字段缺失时输出对应字段与规则，解析失败时用明确的失败状态返回。运行日志与结构化输出分开，避免调试文字混入机器读取的数据。把同一批输入放到更新前后的版本复跑，检查输出合同是否发生变化。

## 参考链接

### 官方 / 规范

- [Model Context Protocol](https://modelcontextprotocol.io/)
- [MarkItDown](https://github.com/microsoft/markitdown)

### 开源（示例，择一深入）

- [mcp-unity](https://github.com/CoderGamester/mcp-unity)
- [Unity-MCP (CoplayDev)](https://github.com/CoplayDev/unity-mcp)

### 补充阅读

- [[AI工具与导航]] · [[Unity-编辑器扩展与效率工具笔记]] · [[AI-Skills实践综述]]
- [Gemini CLI 官方认证说明](https://geminicli.com/docs/get-started/authentication/)
