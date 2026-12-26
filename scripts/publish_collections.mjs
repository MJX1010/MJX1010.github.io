import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { parse, serializeOuter } from "parse5"
import { attribute, elements, escapeHTML, hasClass, textOf } from "./html-data.mjs"
import { themeCSS, themeInit } from "./reader-theme.mjs"

const root = fileURLToPath(new URL("../", import.meta.url))
const { values } = parseArgs({ options: { output: { type: "string", default: "public" } } })
const output = resolve(root, values.output)
const routes = [
  ["collections", "收藏中心"],
  ["weread", "微信读书"],
  ["bilibili", "B 站收藏"],
  ["github-collections", "GitHub 收藏"],
]
const read = (name) => readFile(join(root, name), "utf8")
const number = (value) => value.toLocaleString("zh-CN")
const inside = (node, name) => [...elements(node)].filter((el) => hasClass(el, name))
function required(nodes, key) {
  if (nodes.length !== 1) throw new Error(`发布快照需要唯一的 ${key}，实际有 ${nodes.length} 个`)
  return nodes[0]
}
function inject(html, marker, value) {
  if (html.split(marker).length !== 2) throw new Error("页面模板缺少唯一的 " + marker)
  return html.replace(marker, () => value)
}
function surface(route, html) {
  const links = routes.map(
    ([path, label]) =>
      `<a href="/${path}/"${route === path ? ' aria-current="page"' : ""}>${label}</a>`,
  )
  const bar = `<a class="skip" href="#main">跳至正文</a>
  <header id="top"><div class="shellbar"><a class="brand" href="/">MJX1010<span>知识库</span></a>
  <nav aria-label="收藏导航">${links.join("")}</nav><button type="button" id="theme" data-reader-theme>切换明暗</button></div></header>`
  const end = `<footer><a href="/">博客首页</a><a href="/资讯/GitHub日报/">GitHub 日报</a>
    <a href="/collections/">收藏中心</a><a href="#top">回到顶部 ↑</a></footer>`
  const assets =
    '<link rel="stylesheet" href="/collections/assets/collections.css"><script>' +
    themeInit +
    "</script>"
  const js =
    route === "collections"
      ? ""
      : '<script defer src="/collections/assets/collections.js"></script>'
  html = inject(html, "</head>", assets + js + "</head>")
  html = inject(html, '<main id="main"', bar + '<main id="main"')
  return inject(html, "</main>", "</main>" + end)
}
function actions(text, link) {
  return `<div class="caption"><div id="resultSummary" role="status" aria-live="polite" aria-atomic="true">${text}</div>
    <div class="mini-actions"><button type="button" data-reset-collection hidden>重置筛选</button>
      <a class="resources-link" id="openMore" href="#extras">${link} ↓</a></div></div>`
}

// 仅读取已经审核的公开 HTML。保留快照中的目录与资料，不将本地账户、同步控制台或数据库带入发布页。
async function loadExport(path) {
  const doc = parse(await read(path))
  const nodes = [...elements(doc)]
  const find = (id) =>
    required(
      nodes.filter((el) => attribute(el, "id") === id),
      id,
    )
  const block = (id) => serializeOuter(find(id))
  const data = JSON.parse(textOf(find("libraryData")))
  const control = (id, label, placeholder) => {
    const el = find(id)
    const set = (name, value) => {
      el.attrs = el.attrs.filter((attr) => attr.name !== name)
      el.attrs.push({ name, value })
    }
    set("name", id)
    set("aria-label", label)
    if (placeholder) {
      set("placeholder", placeholder)
      set("autocomplete", "off")
    }
    return serializeOuter(el)
  }
  const sections = inside(doc, "section").filter((el) => attribute(el, "id") !== "library-browser")
  const extras = sections
    .map((el) => {
      const head = required(inside(el, "section-head"), "资料标题")
      const title = textOf(required([...elements(head, "h2")], "资料名称")).trim()
      el.childNodes = el.childNodes.filter((n) => n !== head)
      for (const image of [...elements(el, "img")]) {
        const parent = image.parentNode
        parent.childNodes = parent.childNodes.filter((n) => n !== image)
      }
      return `<details><summary>${escapeHTML(title)}</summary>${serializeOuter(el)}</details>`
    })
    .join("")
  return { data, doc, find, block, control, extras }
}
function libraryPage(snapshot, route, title, date, description, controls, extra, payload, script) {
  const more = route === "weread" ? "书架概览" : "课程与统计"
  const results = ["booksGrid", "emptyState", "pagination"].map(snapshot.block).join("")
  return `<!doctype html>
  <html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title} · MJX1010 知识库</title><meta name="description" content="${escapeHTML(description)}"></head>
  <body data-shelf="${route}">
    <main id="main"><div class="crumb"><a href="/">首页</a> / <a href="/collections/">收藏中心</a> / ${title}</div>
    <div class="titleline"><h1>${title}</h1><span class="date">数据快照　${escapeHTML(date)}</span></div>
    <p class="sub">${description}</p>
    <section id="library-browser" aria-label="${title}目录">${controls}
    ${actions("正在载入…", more)}
    <noscript>开启 JavaScript 后可以检索全部条目，下方资料可直接阅读。</noscript>
    ${results}</section>
    <section id="extras" class="extras"><h2>更多资料</h2>${snapshot.extras}<p class="footnote">${extra}</p></section>
    </main>${payload}<script src="./${script}"></script></body></html>`
}

const books = await loadExport("weread-analysis/index.html")
const videos = await loadExport("bilibili-favorites/index.html")
const github = JSON.parse(await read("collections/github-collections/repos.json"))
const bookDay = textOf(books.find("snapshotNote")).match(/\d{4}-\d{2}-\d{2}/)?.[0]
const biliDay = videos.data.inventoried_at
// 与收藏来源页面的标注时区一致，避免同一份快照在总览和列表上相差一天。
const ghDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(
  new Date(github.capturedAt),
)
if (!bookDay || !biliDay || !github.repos.length) throw new Error("收藏数据不完整")
const counts = videos.data.counts
const subscriptions = books.data.filter((book) => book.sourceType === "article").length

function reader() {
  const field = books.control
  const pills = inject(books.block("quickFilters"), "近三年出版", "2023 年起出版")
  const controls = `<div class="toolrow">${field("searchInput", "搜索书架", "搜索书名、作者、出版社或简介…")}
  ${field("statusFilter", "阅读状态")}${field("categoryFilter", "图书分类")}
  ${field("yearFilter", "出版年份")}${field("sortFilter", "排序")}</div>${pills}`
  const payload = ["libraryData", "categoryOptionsData", "yearOptionsData"]
    .map(books.block)
    .join("")
  const intro = `${number(books.data.length - subscriptions)} 本书和 ${number(subscriptions)} 个公众号订阅。可以按作者、分类或阅读进度查找。`
  return libraryPage(
    books,
    "weread",
    "微信读书",
    bookDay,
    intro,
    controls,
    "评分保留快照中的原始数值。公众号和本地导入条目可能没有直达链接。",
    payload,
    "catalog.js",
  ).replace("近三年出版", "2023 年起出版")
}
function videoShelf() {
  const field = videos.control
  const manage = required(inside(videos.doc, "manage-bar"), "本地管理")
  videos.find("newListInput").attrs.push({ name: "aria-label", value: "新分组名称" })
  const label = required([...elements(manage, "label")], "导入文件")
  label.attrs.push({ name: "role", value: "button" }, { name: "tabindex", value: "0" })
  const controls = `${videos.block("tabBar")}<div class="toolrow">
    ${field("searchInput", "搜索当前栏目", "搜索标题、BV 号、UP 主或分集…")}
    ${field("statusFilter", "本地状态")}${field("categoryFilter", "分类")}${field("sortFilter", "排序")}</div>
    ${videos.block("quickFilters")}<details class="more-tools"><summary>更多筛选、分组与备份</summary>
    <div class="fields">${field("organizeFilter", "整理状态")}${field("sourceFilter", "来源")}${field("listFilter", "自定义分组")}</div>
    ${serializeOuter(manage)}</details>`
  return libraryPage(
    videos,
    "bilibili",
    "B 站收藏",
    biliDay,
    "查找收藏视频、订阅合集和 UP 主。观看状态、标签和备注只保存在本机。",
    controls,
    `${number(counts.subscribed_collections)} 个合集含 ${number(counts.unsubscribed_collections)} 个已取消订阅的历史记录。完整课表、部分分集和仅有简介的合集分开标注。`,
    videos.block("libraryData"),
    "app.js",
  )
}
const caption = (text, date) => `<span>${text}</span><time>${escapeHTML(date)} 快照</time>`
let hub = await read("collections/index.html")
hub = inject(hub, "{{weread}}", caption(number(books.data.length) + " 条书架记录", bookDay))
hub = inject(
  hub,
  "{{bilibili}}",
  caption(
    `${counts.owned_videos} 个视频 · ${counts.subscribed_collections} 个合集 · 关注 ${counts.follows} 位 UP 主`,
    biliDay,
  ),
)
const unique = (key) => new Set(github.repos.map((r) => r[key]).filter(Boolean)).size
hub = inject(
  hub,
  "{{github}}",
  caption(
    `${number(github.repos.length)} 个仓库 · ${unique("category")} 个主题 · ${unique("language")} 种语言`,
    ghDay,
  ),
)
const repoPage = inject(
  inject(await read("collections/github-collections/index.html"), "{{date}}", ghDay),
  "{{results}}",
  actions("正在载入仓库…", "最近加星"),
)
const pages = new Map([
  ["collections", hub],
  ["weread", reader()],
  ["bilibili", videoShelf()],
  ["github-collections", repoPage],
])
async function save(file, body) {
  const target = join(output, file)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, body, "utf8")
}
for (const [route, html] of pages) await save(route + "/index.html", surface(route, html))
await save(
  "collections/assets/collections.css",
  themeCSS + "\n" + (await read("collections/assets/collections.css")),
)
for (const [source, target] of [
  ["collections/assets/collections.js", "collections/assets/collections.js"],
  ["collections/github-collections/catalog.js", "github-collections/catalog.js"],
  ["collections/github-collections/repos.json", "github-collections/repos.json"],
  ["weread-analysis/catalog.js", "weread/catalog.js"],
  ["bilibili-favorites/app.js", "bilibili/app.js"],
])
  await copyFile(join(root, source), join(output, target))
console.log("已生成收藏中心、微信读书、B 站收藏与 GitHub 收藏。")
