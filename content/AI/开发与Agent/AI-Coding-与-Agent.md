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
last_curated: 2026-10-30
source_count: 7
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

## 参考链接

### 官方 / 规范

- [Model Context Protocol](https://modelcontextprotocol.io/)
- [MarkItDown](https://github.com/microsoft/markitdown)

### 开源（示例，择一深入）

- [mcp-unity](https://github.com/CoderGamester/mcp-unity)
- [Unity-MCP (CoplayDev)](https://github.com/CoplayDev/unity-mcp)

### 补充阅读

- [[AI工具与导航]] · [[Unity-编辑器扩展与效率工具笔记]] · [[AI-Skills实践综述]]