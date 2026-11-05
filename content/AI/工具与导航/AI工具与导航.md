---
title: AI工具与导航
tags:
  - AI
  - 工具
description: AI 产品与效率工具导航；以官方主入口 + 适用场景为主
status: reviewed
confidence: 0.7
visibility: public
last_curated: 2026-10-30
source_count: 6
---

## 结论

- 工具分层：**对话/多模态产品 → 编程 Agent → 垂直小工具（转写、检索、笔记）**。每类只留 1–2 个主入口。
- API Key、控制台、账单页一律 private。
- CLI（如 Gemini CLI）适合自动化；注意 Node/npm 版本与终端执行策略。

## 地图

| 层 | 代表方向 | 笔记 |
|----|----------|------|
| 产品 | ChatGPT / Claude / Gemini 等 | [[大模型产品]] |
| 编程 | Cursor、Claude Code、Gemini CLI | [[AI-Coding-与-Agent]] |
| 协议 | MCP 工具生态 | [[AI-Coding-与-Agent]] |
| 笔记/检索 | 各类 AI Note | 选可导出、可本地备份者 |
| Skills | 可执行技能包 | [[AI-Skills实践综述]] |

## Gemini CLI（实践摘要）

- 需较新的 Node/npm；Windows PowerShell 可能要放宽 `ExecutionPolicy`（当前用户级）。
- 通过 npm 全局安装 `@google/gemini-cli`；更新同理。
- 鉴权与项目绑定不写进公开库。

## MyNotes 精读（产品分层 / Gemini CLI 鉴权）

### 按用途选入口（每类 1–2 个）

- **对话产品**：ChatGPT、Claude、Gemini、Grok；国内常用 DeepSeek、Kimi、通义、豆包、元宝等。选型看长上下文、联网检索、文件解析能力和合规要求。
- **Agent / 工作流平台**：Coze（扣子）、Dify 适合低代码编排 Bot 和 RAG；要自托管或接私有模型时优先 Dify 一类开源方案。
- **AI 笔记 / 阅读**：NotebookLM（基于上传资料问答）、Notion AI。资料要能导出，避免锁定在单一平台。
- **单一功能工具**：以图搜图、多模态检索这类小工具按需使用，不进主工作流。
- 导航站（如 AI 工具集合）只当发现入口，正文结论仍要回到官方文档。

### Gemini CLI 鉴权（概念）

- 两条路线：**`GEMINI_API_KEY` 环境变量**（个人 API Key），或 **Google 登录 + `GOOGLE_CLOUD_PROJECT`**（需在 GCP 开启对应 API）。在 CLI 内用 `/auth` 切换。
- 配置目录 `~/.gemini`；项目级用 `.env`。Key 只放环境变量或 Secret 存储，**不进仓库也不进笔记**。
- 需要走代理时用 `HTTPS_PROXY` / `HTTP_PROXY` 环境变量，再用 `curl -v` 验证连通。
- 遇到 `429 Too Many Requests` 时，应查看配额或升级套餐。**轮换多把 Key、第三方「中转 / Balance」聚合绕过限额不收录。**

## 参考链接

### 官方入口

- [Google Gemini API](https://ai.google.dev/)
- [gemini-cli](https://github.com/google-gemini/gemini-cli)
- [Model Context Protocol](https://modelcontextprotocol.io/)

### 补充阅读

- [[AI-Coding-与-Agent]] · [[大模型产品]] · [[AI-Skills实践综述]]