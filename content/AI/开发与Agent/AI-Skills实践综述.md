---
title: AI-Skills实践综述
tags:
  - AI
  - Skills
  - Agent
description: AI Skills（可执行技能包）的用法与治理；不托管具体公司项目技能原文
status: reviewed
confidence: 0.65
visibility: public
last_curated: 2026-10-30
source_count: 3
---

## 结论

- Skills 是给 Agent 的**结构化说明书 + 脚本**，适合固化重复工作流（代码审查、引擎指引、发布检查）。
- **可执行技能文件应放在独立技能仓库或私有库**；公开知识库只写治理原则与示例结构。
- 含公司业务规则、密钥、内网路径的 Skill → 禁止公开。

## 治理清单

1. 每个 Skill 写明适用仓库/技术栈与输入输出。
2. 引用文档用相对路径；避免绝对盘符。
3. 变更 Skill 与变更代码一样走 diff 审查。
4. 定期删除无效 Skill，防止上下文噪声。

## MyNotes 精读（24 个技能文件的模式综述）

> 依据本地私有库中约 24 个 Skill 相关文件（SKILL.md + references + rules）总结的模式。**原文、项目名和目录路径都不公开。**

### 技能包结构

- `SKILL.md` 的 frontmatter 只放 `name` 和 `description`。description 要写清**何时触发**（WHEN …），触发准确度主要由它决定。
- 采用**渐进披露**：SKILL.md 只放核心流程，细节下沉到 `references/*.md`，可执行步骤放 `scripts/`，按需读取，节省上下文。
- 从模板生成后，残留的 placeholder reference 要删掉，否则会成为噪声上下文。

### 常见技能类型

| 类型 | 作用 | 要点 |
|------|------|------|
| 架构守卫（code guardian） | 约束代码放到正确的程序集或分层 | 写清层间引用禁令（如逻辑层禁止引用引擎）；可附 Mermaid 依赖图 |
| 版本指引（如 Unity 2022 LTS） | 只用目标版本的 API | 列出废弃 API 黑名单，限定适用范围（仅限引用 UnityEngine 的程序集） |
| 代码审查（VCS revision reviewer） | 拉取某次提交的 diff 做 CR | 配一份 `common_pitfalls`，例如向量 `Length()` 是模长而非元素个数 |
| 变更记录（flight recorder） | 每次改代码后记录风险 | 不建议「不经确认就自动执行脚本」；应保留人工确认 |
| 工具专家（如 Unity MCP） | 教 Agent 正确调用 MCP 工具 | 附工具清单和冷启动安装步骤 |
| 领域开发（UI 框架 / 局外系统） | 业务模块套路 | 显式声明依赖哪些基础 Skill，避免重复书写 |
| skill-creator | 生成和维护技能 | 先收集具体用例，再规划 references/scripts |

### 规则文件和 Skill 的分工

- 仓库级 `rules`（项目规则）放**始终生效**的硬约束；Skill 放**按需加载**的流程知识。两者不要大段重复。

## 参考链接

### 补充阅读

- [[AI-Coding-与-Agent]] · [[AI工具与导航]]