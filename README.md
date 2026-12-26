# MJX1010 Knowledge Base

基于 Quartz 搭建的个人知识库与数字花园，用于整理 AI、游戏开发、编程基础、工具、资源和技术资讯。

线上地址：

- <https://mjx1010.github.io/>

## 仓库定位

- `content/`：实际发布的知识库内容，按顶层主题和二级专题目录组织
- `content/private/`：私有整理材料，不发布到站点
- `scripts/`：链接整理、内容抓取、索引生成等辅助脚本
- `quartz/`：Quartz 站点构建框架

本仓库已经从“链接导航页”逐步转为“主题正文 + 文末参考链接”的结构。

当前公开目录建议按以下方式维护：

- 顶层大类：`AI`、`游戏`、`计算机`、`工具`、`资源`、`资讯`
- 二级专题：在大类下继续按专题拆子目录，例如 `游戏/引擎/Unity/`、`工具/在线协作/`
- 主题正文：尽量把内容沉淀在主题笔记中，外链统一收敛到文末 `参考链接`
- 首页负责导览，不再额外维护公开的“精选目录”分组

## 公开内容检查

标签统一使用 `AI`、`Android`、`iOS` 和 `Unity`。分级标签的父级也要保持相同拼写，避免不同系统生成同名页面。检查会同时核对笔记标签和 Quartz 输出索引中的标签。

B 站分享链接保留视频路径、分集 `p` 与播放位置 `t`，去掉设备、用户、分享会话和来源参数。外链体检会在请求前去除跟踪字段，但不会改写正文。公开源或构建产物里仍有这类字段时，发布检查会报告文件和行号。

GitHub 收藏数据里的 `unavailable: true` 表示原链接不可用。条目仍可搜索，卡片、最近收藏及待看导出都不再提供该地址。GitHub 标记为归档但仍可访问的仓库继续保留链接。

在只含候选文件的干净副本中运行以下检查。外链报告保存在本机的 `private/link_audit/`。仅凭 403 或网络超时无法判定原文已消失。

```bash
python -m unittest discover -s tests
python scripts/wiki_lint.py --strict
python scripts/harness.py privacy-scan --path content --path collections
python scripts/publication_guard.py --sources
python scripts/harness.py audit-links --root content
npm ci
npx quartz build
node scripts/publish_collections.mjs
python scripts/publication_guard.py --artifact public
```

## 技术博客与公开阅读

博客、阅读工具和收藏目录共用[明暗配色](quartz/styles/palette.json)。文章以 `content/` 的 Markdown 为准。更新一篇文章只需改原文与元数据，构建会重算首页导读、日期存档、主题计数、全文检索和 [Agent 索引](https://mjx1010.github.io/llms.txt)。公开索引位于站点根目录的 `llms.txt`，仅收录可公开阅读的内容。

| 维护目标 | 编辑入口 | 核对方式 |
| --- | --- | --- |
| 发布新笔记 | `content/<主题>/<专题>/<标题>.md` | 填写标题、摘要、标签、文章日期及[公开元数据](content/_meta/frontmatter规范.md)，在最近的栏目页加一条站内链接 |
| 更新首页 | [栏目定义](quartz/util/journal.ts)、[博客组件](quartz/components/Journal.tsx) | 按栏目自动列出公开笔记。导读优先取最新普通文章开头的短段落，缺少合适段落时取摘要。旧笔记无日期时使用最近整理时间 |
| 调整文章排版 | [阅读样式](quartz/styles/journal.scss)、[首页样式](quartz/styles/home.scss) | 检查单栏、双栏、手机、暗色与键盘操作 |
| 维护公开副本 | [Markdown 导出](quartz/plugins/emitters/readingSources.tsx) | 构建后查看 `llms.txt` 和 HTML 的 `rel="alternate" type="text/markdown"`，确认去除了编辑元数据 |
| 维护收藏页 | [收藏中心](collections/index.html)、[共用样式和交互](collections/assets/)、[页面生成入口](scripts/publish_collections.mjs) | 四个入口分别为 `/collections/`、`/weread/`、`/bilibili/` 和 `/github-collections/` |

微信读书和 B 站复用已审核的静态快照。微信读书使用 [catalog.js](weread-analysis/catalog.js) 浏览数据，同步控制台保留在本机生成器中。B 站的分组、观看状态、标签和备注由 [app.js](bilibili-favorites/app.js) 管理。GitHub 收藏读取 [repos.json](collections/github-collections/repos.json)。收藏页保留各自的浏览器存储键，只有在同一浏览器和同一站点来源下才能读到原记录。构建不会刷新账号、上传本地记录或提交代码。

### GitHub 热门项目日报

在仓库根目录运行 `npm run daily`。日期按固定偏移 UTC−08:00 归档，首次执行读取 [GitHub Trending](https://github.com/trending?since=daily) 和 [Trendshift](https://trendshift.io/)。同一天再次执行会复用快照，适合离线编校。

1. 采集结果保存在 `github-daily/data/YYYY-MM-DD.json`。GitHub 原顺序即原排名，日增量取自 GitHub。Trendshift 只用于匹配两榜重合的仓库。主榜为空、指标异常或日期不符时保留原稿。对照榜首次不可用时标记缺测，刷新已有双榜数据时保留完整快照。
2. 在 [项目短评](github-daily/notes.json) 按仓库全名写中文说明。未编写短评时使用仓库公开简介，含标记的简介仅提示查看仓库主页。撰写 [当期导读](github-daily/editions/) 时用日期命名 Markdown，第一行写一级标题，空一行写一段摘要，之后可写二级标题与正文。没有手写导读时使用统计摘要。
3. 运行 `npm run daily -- --all` 从所有快照重建日报。只重建指定日期可用 `npm run daily -- --date YYYY-MM-DD --offline`。刷新当天榜单用 `npm run daily -- --refresh`，保留独立的点评和导读。
4. [站内日报](content/资讯/GitHub日报/) 随 Quartz 构建。独立 Markdown 和可断网阅读的 HTML 位于 `github-daily/output/`。独立稿按项目分段，网页版支持搜索和排序。两者均由[生成器](scripts/github-daily.mjs)写出，修改请回到数据、短评或导读。默认不配置定时任务或公众号流程。

### 本地完整预览与回归

安装依赖后运行 `npm run site:preview`，就绪后访问 [本地站点](http://127.0.0.1:8168/)。指定端口可用 `npm run site:preview -- --port 8170`。只需要静态目录时运行 `npm run site:build`。两者均会核对已有日报、构建 Quartz 与收藏页、检查最终产物，并输出一个新的 `_temp/site-*` 目录。预览仅监听回环地址，本地版不加载访问统计。

```bash
npm run daily -- --check
node node_modules/typescript/bin/tsc --noEmit
npm test
python -B scripts/wiki_lint.py --strict
python -B -m unittest discover -s tests
```

浏览器回归需要 Python Playwright 和 Chromium 或 Chrome。在本地预览运行时，另开终端执行 `python -B tests/reader_smoke.py --port 8168`。使用独立浏览器环境检查阅读、复制、图谱、搜索、排行、收藏保存与导出，阻止外部请求。

## 常用命令

安装依赖：

```bash
npm install
```

仅构建 Quartz 正文时可执行下列命令。默认输出目录是 `public/`，执行前会清空该目录。

```bash
npx quartz build
```

只预览 Quartz 正文和热更新时可使用下列命令。收藏目录由前述完整预览命令生成。

```bash
npx quartz build --serve
```

生成 Unity 知识索引：

```bash
python scripts/harness.py build-topic-index
```

检查公开知识库治理状态：

```bash
python scripts/wiki_lint.py
```

刷新公开内容 manifest：

```bash
python scripts/wiki_lint.py --write-manifest
```

执行 GitHub 仓库安全体检：

```bash
python scripts/harness.py github-account-audit --owner MJX1010 --email your_email@example.com
```

提交前执行隐私扫描：

```bash
python scripts/harness.py privacy-scan --path scripts --path .trae --path Agent.md
```

按限定范围提交并推送：

```bash
python scripts/harness.py sync-git --message "update harness" --path .trae --path scripts
```

## 一键发布

Windows 下可直接运行：

```bat
publish.bat
```

脚本会执行以下流程：

1. 重新生成 Unity 知识索引
2. 执行 Quartz 构建校验
3. 自动 `git add -A`
4. 自动提交并推送到 `origin/main`
5. 由 GitHub Actions 自动部署到 GitHub Pages

## 内容维护约定

- 正式知识尽量沉淀到主题正文，不再维护公开的历史链接池目录
- 外部链接统一保留在正文末尾的 `参考链接`
- 需要登录态、公司账号或私有访问权限的内容放入 `content/private/`
- 批量整理链接时，优先更新现有主题正文或补充资料分组，而不是新增孤立链接页
- 公开笔记优先补齐 `status`、`confidence`、`visibility`、`last_curated` 等 frontmatter 字段

## 备注

- Quartz 上游项目：<https://github.com/jackyzha0/quartz>
- 本仓库是基于 Quartz 定制后的个人知识库站点仓库，不是 Quartz 官方源码仓库本身
