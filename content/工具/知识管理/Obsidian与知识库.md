---
title: Obsidian 与知识库
tags:
  - 开发工具
  - 知识管理
  - obsidian
  - markdown
status: reviewed
confidence: 0.7
visibility: public
last_curated: 2026-12-08
source_count: 6
---

## 定位说明

面向 Obsidian 知识库维护、笔记迁移和附件治理的工具整理。重点不是“收集插件名字”，而是把迁移链路、格式边界和落地顺序讲清楚，方便后续把历史笔记体系平滑迁入 Markdown 知识库。

## 一、Agent / Vault 能力扩展

- `obsidian-skills` 提供了一组面向 Agent 的 Obsidian 技能，覆盖 Obsidian Markdown、Bases、JSON Canvas、Obsidian CLI 和网页正文抽取，适合把 Agent 直接接入本地 vault 的编辑工作流。
- 这类 skill 的价值不在“多一个入口”，而在于让 Agent 知道 Obsidian 特有的语法和文件形态，例如 wikilink、callout、`.canvas`、`.base` 以及 CLI 操作。
- 如果你的知识库工作流已经依赖 Claude Code / Codex CLI，这类 skill 比单纯保存提示词更稳定，因为它把文件格式约束和工具调用方式一起封装了。

## 二、为知笔记迁移链路

- `wiz_export` 是最直接的导出器：通过账号、密码和文件夹参数，把为知笔记导出为 Markdown，适合快速做批量冷迁移。
- `wiz-markdown` 更像底层能力库，核心用途是从为知 HTML 中提取嵌入的 Markdown，适合做二次开发或补齐自定义转换流程。
- `wiz-to-obsidian` 是更完整的迁移方案：它读取本地 `index.db`，解压 `ziw` 包里的 `index.html`，再按笔记类型转换为 Markdown，并处理附件和部分图片下载。
- 从迁移原理看，真正关键的不是“转成 md”本身，而是先摸清为知的本地存储结构：数据库索引、`ziw` 压缩包、HTML 正文、任务清单 XML 都是不同来源，不能只靠表面导出。

## 三、迁移边界与风险

- `wiz-to-obsidian` 明确支持 markdown 笔记、普通笔记和 `todolist2` 任务清单，但普通笔记转 Markdown 时会丢失加粗、字体、颜色、缩进等富文本样式。
- 加密笔记必须先在为知里解密，附件也要先确保已经下载到本地，否则转换过程只能继续执行并把缺失项留给人工补。
- 任务清单类笔记不支持附件和文档链接，说明“任务系统迁移”和“正文迁移”应拆成两条处理链路，不能假设一把梭就能完整保真。
- 批量迁移前最好先做小样本验证，尤其是目录层级、附件命名、图片链接和中英文标题，避免一次性导出后再大面积返工。

## 四、附件治理

- `obsidian-attachment-manager` 适合解决迁移后的附件混乱问题：它可以把附件目录名和笔记名绑定，自动重命名粘贴图片、附件目录和附件文件，还能按需隐藏附件目录。
- 这个插件也支持把当前打开笔记中的远程图片下载到本地附件目录，适合把历史 HTTP 图片逐步收成本地资源。
- 使用时要注意它会改写 Obsidian 的两个设置：新链接格式和默认附件存放位置。对于已有 vault，先确认你的链接策略和附件策略，再启用自动化改名。

## 五、推荐落地顺序

1. 先做样本迁移，验证目录、命名、附件和样式损失边界。
2. 再做批量导出，把“原始导出结果”和“整理后的正式笔记”分开保存。
3. 导入 Obsidian 后，优先统一附件目录、远程图片、本地引用和 frontmatter。
4. 最后再让 Agent 参与整理，把原文内容提取、归并到现有主题笔记，而不是原样把外链或导出文件堆进库里。

## 资料收敛说明

- 本页保留的是“可形成稳定迁移流程”的工具，不保留零散教程页和搜索结果页。
- 对导出器、库和插件，正文优先沉淀其处理边界、依赖前提和适用位置，避免只留下仓库链接却不知道如何组合使用。

## MyNotes 精读（插件 / 编辑器 / 图床）

- **Templater**（模板脚本）和 **Dataview**（按 frontmatter 查询列表或表格）是 Obsidian 结构化的两大基础插件。官方文档：[Templater](https://silentvoid13.github.io/Templater/introduction.html)、[Dataview](https://blacksmithgu.github.io/obsidian-dataview/)。
- 其他 Markdown 编辑器：Typora（所见即所得）、Yank Note（可扩展）、blinko（卡片式速记，可自托管）。都是付费或开源正版渠道。**授权码不写进任何笔记。**
- 图床：PicGo（多平台上传客户端）配合对象存储或 GitHub 仓库；免费图床（如 SM.MS）只适合非关键图片。长期知识库优先使用仓库内附件。

## 从原笔记到可维护的专题正文

留存源文件时，整理工作的关键是建立一份可以追溯的对应关系。先记录原稿的位置、编码、内容摘要和主题。发现逐字节相同的副本时，共用一条整理任务，各位置仍保留。标题相同却内容不同的笔记要分别核对，防止覆盖有用的补充或修订。

### 编辑时保留证据

1. 选定目标专题和读者要解决的问题，找出现有站点的近邻页面。
2. 对照多份原笔记列出相同结论、相互冲突的说法和缺少验证的步骤。
3. 对版本敏感的结论查当前官方文档。保留可核实的操作、示例和故障判断。
4. 将素材中仅需在本机查看的原稿和附件留在源库。正文示例用虚构数据和可替换参数。
5. 用生成产物检查标题锚点、图文附件和站内引用。导出前对照清单确认完整正文可以阅读。

## 校验附件和引用

旧知识库经常用文件名查找附件。同名图片存在多个目录时，改成对照原图内容和 SHA-256 指向稳定路径。重写链接后同时核对 HTTP 状态和浏览器是否真实加载。逐步归档或移除旧原稿前，先确认事实、必要图示和引用已经在新条目中可找到。

## 用一组样本文档固定共享库的最小配置

先用两个文档和一张附件构造样本。文档 A 链接到文档 B 的一处标题，再嵌入一张附件图；文档 B 放回链接。把附件放在共享库确定的目录，在第二个干净环境打开样本，确认链接、图像与重命名行为。这个样本比单独比较插件列表更能发现路径契约的问题。

共享库约定会随笔记传播的内容，例如 Markdown 正文、附件位置和写作模板。个人面板、插件状态、账号设置和本机路径由本地使用者维护。引入新插件前先在样本库验证停用插件后正文仍能读懂、普通 Markdown 渲染器仍能访问核心内容。

以后收拢历史附件时先用摘要识别完全相同的内容。遇到同名不同图时保留可辨识的文件名，并逐个更新引用。换路径之前保存原始映射，最终构建后再核查真正显示的图片和标题锚点。

## 参考链接

> 以下链接保留为仍有必要回看的原始资料入口。

### 官方 / 项目入口

- [kepano/obsidian-skills](https://github.com/kepano/obsidian-skills)
- [galaio/wiz_export](https://github.com/galaio/wiz_export)
- [altairwei/wiz-markdown](https://github.com/altairwei/wiz-markdown)
- [chenfeicqq/wiz-to-obsidian](https://github.com/chenfeicqq/wiz-to-obsidian)
- [chenfeicqq/obsidian-attachment-manager](https://github.com/chenfeicqq/obsidian-attachment-manager)