import { parse } from "parse5"
import { attribute, elements, hasClass, textOf } from "./html-data.mjs"

export const githubURL = "https://github.com/trending?since=daily"
export const trendshiftURL = "https://trendshift.io/"
const fullName = /^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/
const plain = (node) => textOf(node).replace(/\s+/g, " ").trim()

export function parseGitHub(html) {
  const rows = [...elements(parse(html), "article")].filter((node) => hasClass(node, "Box-row"))
  if (!rows.length) throw new Error("没有读到 GitHub 日榜项目，停止生成")
  const seen = new Set()
  return rows.map((row) => {
    const cells = [...elements(row)]
    const heading = cells.find((n) => n.tagName === "h2")
    const link = heading && [...elements(heading, "a")][0]
    const name = attribute(link, "href")?.replace(/^\//, "")
    const starCount = plain(cells.find((n) => attribute(n, "href") === "/" + name + "/stargazers"))
    const today = plain(cells.find((n) => hasClass(n, "float-sm-right"))).match(
      /^([\d,]+) stars? today$/i,
    )
    const integer = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/
    if (
      !name ||
      !fullName.test(name) ||
      !integer.test(starCount) ||
      !today ||
      !integer.test(today[1]) ||
      seen.has(name.toLowerCase())
    ) {
      throw new Error("GitHub 排行行缺失、重复或指标格式改变，保留上一期")
    }
    seen.add(name.toLowerCase())
    return {
      name,
      language:
        plain(cells.find((n) => attribute(n, "itemprop") === "programmingLanguage")) || "未标注",
      stars: Number(starCount.replaceAll(",", "")),
      today: Number(today[1].replaceAll(",", "")),
      description: plain(cells.find((n) => n.tagName === "p")).slice(0, 280),
    }
  })
}

export function parseTrendshift(html) {
  for (const node of elements(parse(html), "script")) {
    if (attribute(node, "type") !== "application/ld+json") continue
    const list = JSON.parse(textOf(node))
    if (list["@type"] !== "ItemList" || !Array.isArray(list.itemListElement)) continue
    const positions = new Map()
    for (const row of list.itemListElement) {
      const name = row.item?.name?.toLowerCase()
      if (
        !name ||
        !fullName.test(name) ||
        positions.has(name) ||
        row.position !== positions.size + 1
      ) {
        throw new Error("Trendshift 榜单条目不完整")
      }
      positions.set(name, row.position)
    }
    if (positions.size && positions.size === list.numberOfItems) return positions
  }
  throw new Error("未读到完整的 Trendshift 排行")
}

// 日期按工作区固定偏移归档。两个服务各自统计，禁止由不同采集时刻的累计数推算日增量。
export function localDay(now = new Date()) {
  return new Date(now.getTime() - 8 * 3600000).toISOString().slice(0, 10)
}

export function snapshot(github, comparison) {
  const projects = parseGitHub(github.html)
  const data = { githubAt: github.at, projects }
  if (comparison) {
    try {
      if (localDay(new Date(comparison.at)) !== localDay(new Date(github.at))) {
        throw new Error("两榜采集日期不一致")
      }
      const ranks = parseTrendshift(comparison.html)
      data.trendshiftAt = comparison.at
      data.trendshiftSize = ranks.size
      for (const project of projects) {
        const position = ranks.get(project.name.toLowerCase())
        if (position) project.trendshift = position
      }
    } catch (error) {
      console.warn("交叉排名缺测。" + error.message)
    }
  }
  return data
}

async function download(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "MJX1010 knowledge base trend reader" },
    signal: AbortSignal.timeout(20000),
  })
  if (!res.ok) throw new Error(new URL(url).hostname + " 返回 HTTP " + res.status)
  return { html: await res.text(), at: new Date().toISOString() }
}

export async function collect() {
  const [github, trendshift] = await Promise.all([
    download(githubURL),
    download(trendshiftURL).catch((e) => {
      console.warn("Trendshift 本次不可用。" + e.message)
      return null
    }),
  ])
  return snapshot(github, trendshift)
}

export function validateData(data, date) {
  const validTime = (value) => typeof value === "string" && Number.isFinite(Date.parse(value))
  if (
    !validTime(data.githubAt) ||
    localDay(new Date(data.githubAt)) !== date ||
    !Array.isArray(data.projects) ||
    !data.projects.length
  )
    throw new Error("采集日期或项目列表无效")
  const paired = Object.hasOwn(data, "trendshiftAt")
  const positive = (value) => Number.isSafeInteger(value) && value > 0
  if (
    paired !== Object.hasOwn(data, "trendshiftSize") ||
    (paired &&
      (!validTime(data.trendshiftAt) ||
        localDay(new Date(data.trendshiftAt)) !== date ||
        !positive(data.trendshiftSize)))
  )
    throw new Error("交叉榜单时间或条数无效")
  const names = new Set(),
    ranks = new Set()
  for (const row of data.projects) {
    if (
      typeof row.name !== "string" ||
      !fullName.test(row.name) ||
      names.has(row.name.toLowerCase()) ||
      typeof row.language !== "string" ||
      !row.language.trim() ||
      typeof row.description !== "string" ||
      !Number.isSafeInteger(row.stars) ||
      row.stars < 0 ||
      !Number.isSafeInteger(row.today) ||
      row.today < 0
    )
      throw new Error("仓库名重复或指标无效")
    names.add(row.name.toLowerCase())
    if (row.trendshift !== undefined) {
      if (
        !paired ||
        !positive(row.trendshift) ||
        row.trendshift > data.trendshiftSize ||
        ranks.has(row.trendshift)
      )
        throw new Error("交叉排名无效")
      ranks.add(row.trendshift)
    }
  }
}
