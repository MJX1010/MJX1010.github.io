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

## 常用命令

安装依赖：

```bash
npm install
```

本地构建：

```bash
npx quartz build
```

本地预览：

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
