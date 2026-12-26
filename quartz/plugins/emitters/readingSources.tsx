import type { QuartzEmitterPlugin } from "../types"
import type { QuartzPluginData } from "../vfile"
import { write } from "./helpers"
import { FullSlug, joinSegments, pathToRoot } from "../../util/path"
import { articleDate, articles, hasReadingSource, subjects } from "../../util/journal"

function markdownUrl(data: QuartzPluginData) {
  return joinSegments(pathToRoot(data.slug!), data.slug! + ".md")
}

export function sourceNames(files: QuartzPluginData[]) {
  const names = new Map<string, string | null>()
  for (const file of files.filter(hasReadingSource)) {
    const slug = file.slug!
    const path = file.relativePath!.replace(/\.md$/, "")
    const folder = slug.replace(/\/index$/, "")
    const namesForFile = [
      slug,
      path,
      folder,
      path.split("/").pop()!,
      file.frontmatter!.title,
      ...(file.frontmatter?.aliases ?? []),
    ]
    for (const key of namesForFile) {
      if (!names.has(key)) names.set(key, slug)
      else if (names.get(key) !== slug) names.set(key, null)
    }
  }
  // 完整路径优先于重名标题，短名有歧义时只显示文字。
  for (const file of files.filter(hasReadingSource)) {
    names.set(file.slug!, file.slug!)
    names.set(file.relativePath!.replace(/\.md$/, ""), file.slug!)
  }
  return names
}

export function readingText(
  data: QuartzPluginData,
  raw: string,
  names: Map<string, string | null>,
) {
  const root = pathToRoot(data.slug!)
  // 公开笔记使用 YAML。只允许完整、独立的结束行，异常时停止导出，不能泄露编辑字段。
  const header = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?^---[ \t]*(?:\r?\n|$)/m
  const metadata = header.exec(raw)
  if (!metadata || metadata.index !== 0) throw new Error("公开笔记的元数据边界无效：" + data.slug)
  const body = raw
    .replace(header, "")
    .replace(/<!--[\s\S]*?-->|%%[\s\S]*?%%/g, "")
    .replace(/\[\[([^\]\n]+)\]\]/g, (_, target: string) => {
      const [link, label] = target.split("|")
      const [id, anchor] = link.split("#")
      const slug = names.get(id.replace(/\.md$/, ""))
      if (!slug) return label || id
      return `[${label || id}](${joinSegments(root, encodeURI(slug) + ".md")}${anchor ? "#" + encodeURIComponent(anchor) : ""})`
    })
  return `# ${data.frontmatter!.title}\n\n${body.trim()}\n`
}

export const ReadingSources: QuartzEmitterPlugin = () => ({
  name: "ReadingSources",
  externalResources: () => ({
    additionalHead: [
      (page) => (
        <>
          {hasReadingSource(page) && (
            <link rel="alternate" type="text/markdown" href={markdownUrl(page)} />
          )}
          <link rel="describedby" href={joinSegments(pathToRoot(page.slug!), "llms.txt")} />
        </>
      ),
    ],
  }),
  async *emit(ctx, content) {
    // 使用已经通过 Quartz 发布过滤的 VFile，绝不另行遍历磁盘中的私有笔记。
    const files = content.map(([, file]) => file).filter((file) => hasReadingSource(file.data))
    if (!files.length) return
    const metadata = files.map((f) => f.data)
    const names = sourceNames(metadata)
    const groups = new Map<string, string[]>()
    for (const file of files) {
      const data = file.data
      const slug = data.slug!
      let source = readingText(data, String(file.value), names)
      if (slug === "archives") {
        const links = articles(metadata).map(
          (item) =>
            `- ${articleDate(item)} [${item.frontmatter!.title}](${encodeURI(item.slug!)}.md)`,
        )
        source += "\n" + links.join("\n") + "\n"
      }
      if (slug !== "index") yield write({ ctx, slug, ext: ".md", content: source })
      const folder = slug.includes("/") ? slug.split("/")[0] : "导航"
      const label = subjects.find(([id]) => id === folder)?.[1] ?? folder
      const group = groups.get(label) ?? []
      const title = data.frontmatter!.title.replace(/[\[\]\r\n]/g, " ")
      group.push(`- [${title}](${encodeURI(slug)}.md)`)
      groups.set(label, group)
    }
    const index = [
      `# ${ctx.cfg.configuration.pageTitle}`,
      "> 公开技术文章、阅读笔记和 GitHub 日报。以下链接提供 Markdown 正文。",
    ]
    for (const [label, links] of [...groups].sort(([a], [b]) => a.localeCompare(b, "zh-CN"))) {
      index.push("## " + label, links.sort().join("\n"))
    }
    // 首页和 Agent 目录均由已公开的实际文章生成，不依赖笔记库中手工维护的旧链接表。
    if (metadata.some((item) => item.slug === "index")) {
      const directory = index
        .join("\n\n")
        .split("\n")
        .filter((line) => !line.endsWith("](index.md)"))
      yield write({
        ctx,
        slug: "index" as FullSlug,
        ext: ".md",
        content: directory.join("\n") + "\n",
      })
    }
    yield write({ ctx, slug: "llms" as FullSlug, ext: ".txt", content: index.join("\n\n") + "\n" })
  },
})
