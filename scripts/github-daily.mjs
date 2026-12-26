import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import { remark } from "remark"
import remarkGfm from "remark-gfm"
import remarkRehype from "remark-rehype"
import { toHtml } from "hast-util-to-html"
import { transform } from "esbuild"
import { dump } from "js-yaml"
import { collect, githubURL, localDay, trendshiftURL, validateData } from "./github-trends.mjs"
import { escapeHTML } from "./html-data.mjs"
import { themeCSS, themeInit } from "./reader-theme.mjs"

const root = fileURLToPath(new URL("../", import.meta.url))
const base = join(root, "github-daily")
const site = join(root, "content", "资讯", "GitHub日报")
const read = (path) => readFileSync(path, "utf8")
const json = (path) => JSON.parse(read(path))
const num = (value) => value.toLocaleString("en-US")
const time = (stamp) =>
  new Date(Date.parse(stamp) - 8 * 3600000).toISOString().slice(0, 16).replace("T", " ")

// 外部描述只作纯文本。不能让仓库描述变成 HTML、Obsidian 链接、表格新列或自动外链。
export function cell(value) {
  // Quartz 会在 Markdown 实体解码后再次解析双链、高亮及标签。疑似标记不进入公开稿。
  if (/[<>\[\]]|==|%%|&#(?:x[\da-f]+|\d+);/i.test(value)) return "内容详见仓库主页。"
  return escapeHTML(value.replace(/\s+/g, " ").trim())
    .replace(/[\\|`*_[\]~!$]/g, (ch) => "&#" + ch.charCodeAt(0) + ";")
    .replace(/https?:\/\/\S+/gi, "（见项目主页）")
}

export function report(date, data, notes, editorial = "") {
  validateData(data, date)
  const all = data.projects
    .map((row, i) => ({ ...row, rank: i + 1 }))
    .sort((a, b) => b.today - a.today)
  const overlap = all.filter((p) => p.trendshift).length
  const sum = (rows) => rows.reduce((s, p) => s + p.today, 0)
  const total = sum(all)
  const leaders = sum(all.slice(0, 3))
  const paired = !!data.trendshiftAt
  const languages = new Map()
  for (const p of all) languages.set(p.language, (languages.get(p.language) ?? 0) + 1)
  const distribution = [...languages]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"))
    .map(([l, n]) => cell(l) + " " + n + " 个")
    .join("，")
  let headline = date + " 热门项目"
  let description =
    all.length + " 个仓库合计新增 " + num(total) + " 个 Star。" + all[0].name + " 的增量最高。"
  let features = ""
  if (editorial.trim()) {
    const match = editorial
      .trim()
      .replaceAll("\r\n", "\n")
      .match(/^# ([^\n]+)\n\n([^\n]+)(?:\n\n([\s\S]+))?$/)
    if (!match) throw new Error(date + " 的导读需要一级标题、空行和一段摘要")
    headline = match[1].trim()
    description = match[2].trim()
    features = match[3] ?? ""
  }
  const title = "GitHub 日报｜" + headline
  const stats = [
    "本期 GitHub 日榜收录 **" + all.length + "** 个项目，合计新增 **" + num(total) + "** 个 Star。",
    paired
      ? "其中 **" + overlap + "** 个也在 Trendshift 日榜前 " + data.trendshiftSize + " 名。"
      : "本期未取得 Trendshift 数据，双榜情况未知。",
    total && all.length > 3
      ? "增量前三名共新增 " +
        num(leaders) +
        " 个，占本期总增量的 " +
        ((leaders * 100) / total).toFixed(1) +
        "%。"
      : "",
  ].join("")
  const entries = all.map((p) => ({
    link: `[${p.name}](https://github.com/${p.name})`,
    language: cell(p.language),
    today: "+" + num(p.today),
    total: num(p.stars),
    github: p.rank,
    trendshift: p.trendshift ?? (paired ? "—" : "缺测"),
    note: cell(notes[p.name] || p.description || "仓库未提供简介。"),
  }))
  const table = [
    "| 项目 | 主要语言 | 今日新增 | 累计 Star | GitHub 排名 | Trendshift 排名 | 一句话介绍 |",
    "| --- | --- | ---: | ---: | ---: | ---: | --- |",
    ...entries.map(
      (p) =>
        `| ${p.link} | ${p.language} | ${p.today} | ${p.total} | ${p.github} | ${p.trendshift} | ${p.note} |`,
    ),
  ].join("\n")
  const blocks = entries
    .map((p, i) =>
      [
        `### ${i + 1}. ${p.link}`,
        p.note,
        `**今日新增 ${p.today}**　累计 ${p.total} Star　${p.language}`,
        `GitHub 第 ${p.github} 名` +
          (typeof p.trendshift === "number" ? `　Trendshift 第 ${p.trendshift} 名` : ""),
      ].join("\n\n"),
    )
    .join("\n\n")
  const references = [
    "- [GitHub Trending 日榜](" +
      githubURL +
      ")，采集于 " +
      time(data.githubAt) +
      "（UTC−08:00）。",
    ...(paired
      ? [
          "- [Trendshift 日榜](" +
            trendshiftURL +
            ")，采集于 " +
            time(data.trendshiftAt) +
            "（UTC−08:00）。",
        ]
      : []),
  ]
  const renderBody = (ranking, showRanks) =>
    [
      description,
      stats,
      "**主要语言分布**　" + distribution + "。",
      features,
      "## 项目排行",
      "按当日新增 Star 降序排列，保留 GitHub 原始名次。",
      ranking,
      "## 数据怎么读",
      "日增量来自 GitHub 页面显示的 “stars today”，累计数取采集时的读数。日期按采集地的固定时区归档，相邻两期的统计时段可能重叠，不能把增量相加当成多日净增。" +
        (paired
          ? "两榜按仓库全名比对，" +
            (showRanks
              ? "横线表示未出现在本次对照范围。"
              : "仅标注两榜重合项目的 Trendshift 名次。")
          : "") +
        "项目介绍依据公开资料整理，未逐个安装实测。",
      "## 参考链接",
      references.join("\n"),
    ]
      .filter(Boolean)
      .join("\n\n") + "\n"
  const body = renderBody(table, true)
  const curated = !!editorial.trim() && all.every((p) => notes[p.name])
  const frontmatter = {
    title,
    description,
    tags: ["GitHub", "开源"],
    date,
    modified: date,
    status: curated ? "reviewed" : "seed",
    confidence: curated ? 0.9 : 0.6,
    visibility: "public",
    last_curated: date,
    source_count: all.length + references.length,
    cssclasses: ["github-daily"],
  }
  const siteMarkdown =
    "---\n" + dump(frontmatter, { lineWidth: -1, noRefs: true }) + "---\n\n" + body
  const markdown = "# " + title + "\n\n" + date + "\n\n" + renderBody(blocks, false)
  return { date, title, description, body, markdown, siteMarkdown }
}

async function standalone(issue) {
  const md = remark().use(remarkGfm).use(remarkRehype)
  const body = toHtml(await md.run(md.parse(issue.body)))
  const css = read(join(root, "quartz/styles/daily.css"))
  const local = read(join(base, "offline.css"))
  const script = await transform(read(join(root, "quartz/components/scripts/daily.inline.ts")), {
    loader: "ts",
    minify: true,
    format: "iife",
  })
  const title = escapeHTML(issue.title)
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · ${issue.date}</title>
<link rel="alternate" type="text/markdown" href="./${issue.date}.md">
<style>${themeCSS}\n${local}\n${css}</style>
<script>${themeInit}</script></head>
<body data-offline id="top"><header><strong>MJX1010 知识库</strong><button type="button" data-reader-theme>切换明暗</button></header>
<main><article class="github-daily"><h1>${title}</h1>
<div class="info"><time>${issue.date}</time><a href="./${issue.date}.md" download>下载 Markdown</a></div>
${body}</article></main><footer><a href="#top">回到开头 ↑</a></footer>
<script>${script.code}</script></body></html>\n`
}

function save(path, text) {
  if (existsSync(path) && read(path) === text) return
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text, "utf8")
}

export async function generate({
  date = localDay(),
  refresh = false,
  offline = false,
  check = false,
} = {}) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    throw new Error("日期需为有效的 YYYY-MM-DD")
  if (refresh && (date !== localDay() || offline || check))
    throw new Error("只能刷新今天的数据，不能与离线或核对模式合用")
  const path = join(base, "data", date + ".json")
  const existing = existsSync(path)
  if (!existing && (date !== localDay() || offline || check))
    throw new Error("缺少该日期的快照，不能用今天的榜单回填")
  const fetching = refresh || !existing
  if (fetching) console.log("正在读取公开日榜…")
  const data = fetching ? await collect() : json(path)
  if (fetching && existing && !data.trendshiftAt && json(path).trendshiftAt)
    throw new Error("暂时无法获取对照榜，已保留原来的双榜快照")
  const article = join(base, "editions", date + ".md")
  const issue = report(
    date,
    data,
    json(join(base, "notes.json")),
    existsSync(article) ? read(article) : "",
  )
  const target = join(site, date + ".md")
  if (check) {
    if (!existsSync(target) || read(target).replaceAll("\r\n", "\n") !== issue.siteMarkdown)
      throw new Error("站内日报与快照或点评不同步，请重新生成 " + date)
  } else {
    const html = await standalone(issue)
    // 所有来源和模板通过校验后才落盘。不改写人工导读与短评。
    if (fetching) save(path, JSON.stringify(data, null, 2) + "\n")
    save(target, issue.siteMarkdown)
    save(join(base, "output", date + ".md"), issue.markdown)
    save(join(base, "output", date + ".html"), html)
  }
  console.log(
    date +
      "　" +
      data.projects.length +
      " 个项目　" +
      (check ? "核对通过" : "已生成 Markdown 和独立 HTML"),
  )
}

export function renderArchive(issues) {
  const date = issues[0][0]
  const list = issues
    .map(
      ([day, title]) =>
        "- " +
        day +
        "　[[资讯/GitHub日报/" +
        day +
        "|" +
        title.replace(/^GitHub 日报｜/, "") +
        "]]",
    )
    .join("\n")
  return `---
title: GitHub 热门项目日报
tags:
  - GitHub
  - 开源
description: 按日期阅读开源项目短评、当日新增 Star 和两份热门榜单的重合情况。
status: reviewed
confidence: 0.9
visibility: public
last_curated: ${date}
source_count: 2
cssclasses: [daily-archive]
---

每期选取值得关注的项目，按当日新增 Star 排序，附仓库链接和中文短评。想找以前加星的仓库，可以打开<a href="/github-collections/" data-router-ignore>我的 GitHub 收藏</a>。

## 历期日报

${list}

## 参考链接

- [GitHub Trending](${githubURL})
- [Trendshift](${trendshiftURL})
`
}

export function verifyEditionDates(dates, files) {
  const snapshots = new Set(dates)
  if (!snapshots.size) throw new Error("未找到日报快照")
  for (const name of files) {
    if (/^\d{4}-\d{2}-\d{2}\.md$/.test(name) && !snapshots.has(name.slice(0, -3))) {
      throw new Error("有已生成的日报缺少来源快照，请核实后再生成：" + name)
    }
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      date: { type: "string" },
      refresh: { type: "boolean" },
      offline: { type: "boolean" },
      check: { type: "boolean" },
      all: { type: "boolean" },
    },
  })
  if ((values.all || values.check) && (values.date || values.refresh))
    throw new Error("全量生成或核对只能使用已保存的快照")
  const dates = () =>
    readdirSync(join(base, "data"))
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .map((f) => f.slice(0, 10))
      .sort()
      .reverse()
  if (existsSync(site)) verifyEditionDates(dates(), readdirSync(site))
  if (values.all || values.check) {
    for (const date of dates()) await generate({ ...values, offline: true, date })
  } else await generate(values)
  const issues = dates().map((date) => {
    const article = join(base, "editions", date + ".md")
    return [
      date,
      existsSync(article) ? read(article).split(/\r?\n/)[0].replace(/^# /, "") : date + " 热门项目",
    ]
  })
  const archive = renderArchive(issues)
  const path = join(site, "_index.md")
  if (values.check) {
    if (read(path).replaceAll("\r\n", "\n") !== archive) throw new Error("日报目录与期数不一致")
  } else save(path, archive)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
