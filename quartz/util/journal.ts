import type { QuartzPluginData } from "../plugins/vfile"
import { FullSlug, resolveRelative } from "./path"

export const dailyFolder = "资讯/GitHub日报/"
export const subjects = [
  ["游戏", "游戏开发"],
  ["AI", "AI 与 Agent"],
  ["计算机", "计算机基础"],
  ["工具", "工具与效率"],
  ["读书", "个人书房"],
  ["资源", "资源与素材"],
  ["资讯", "资讯与社区"],
] as const

export function hasReadingSource(data: QuartzPluginData) {
  const meta = data.frontmatter
  return Boolean(
    data.slug &&
    data.relativePath &&
    meta?.visibility === "public" &&
    meta.draft !== true &&
    meta.draft !== "true" &&
    meta.status !== "draft",
  )
}

export function articleDate(data: QuartzPluginData) {
  const meta = data.frontmatter
  // 旧笔记只有整理日期。构建时间和 Git 检出时间都不能充当发布日期。
  return String(meta?.date ?? meta?.last_curated ?? "").split("T")[0]
}

export function articles(files: QuartzPluginData[]) {
  return files
    .filter(
      (f) =>
        hasReadingSource(f) &&
        f.slug !== "index" &&
        f.slug !== "archives" &&
        !f.slug!.endsWith("/index"),
    )
    .sort(
      (a, b) =>
        articleDate(b).localeCompare(articleDate(a)) ||
        a.frontmatter!.title.localeCompare(b.frontmatter!.title, "zh-CN"),
    )
}

export function isDaily(f: QuartzPluginData) {
  return f.slug?.startsWith(dailyFolder) && !f.slug.endsWith("/index")
}

export function latestDaily(files: QuartzPluginData[]) {
  return files
    .filter((f) => isDaily(f) && hasReadingSource(f))
    .sort((a, b) => articleDate(b).localeCompare(articleDate(a)))[0]
}

export function journalLink(from: QuartzPluginData, to: string) {
  return resolveRelative(from.slug!, to as FullSlug)
}
