import { test } from "node:test"
import assert from "node:assert/strict"
import { sourceNames, readingText } from "./readingSources"
import { articleDate, articles, hasReadingSource } from "../../util/journal"
import type { QuartzPluginData } from "../vfile"
import type { FilePath, FullSlug } from "../../util/path"
import { remark } from "remark"
import { VFile } from "vfile"
import { JournalIntro } from "../transformers/journalIntro"

const note = (slug: string, meta: Record<string, unknown> = {}): QuartzPluginData => ({
  slug: slug as FullSlug,
  relativePath: (slug + ".md") as FilePath,
  frontmatter: { title: slug.split("/").pop()!, visibility: "public", ...meta },
})

test("只导出已经公开的文章，移除编辑字段、隐藏注释和唯一短名之外的歧义链接", () => {
  const current = note("a/intro")
  const names = sourceNames([
    current,
    note("b/guide"),
    note("x/basics"),
    note("y/basics"),
    note("hidden", { visibility: "private" }),
    note("draft", { draft: true }),
  ])
  const source = readingText(
    current,
    "---\ninternal: test\n---\n正文 [[guide|查看]] [[basics]] [[hidden|隐藏]] %%test%% <!--test-->",
    names,
  )
  assert.match(source, /\[查看\]\(\.\.\/b\/guide\.md\)/)
  assert.doesNotMatch(source, /internal|hidden|test|\[\[|basics\.md/)
  assert.equal(names.has("draft"), false)
  assert.equal(hasReadingSource(note("none", { visibility: undefined })), false)
  assert.equal(hasReadingSource(note("skip", { status: "draft" })), false)
})

test("归档以笔记日期为准，忽略目录、草稿和归档页面自身", () => {
  const old = note("a/old", { date: "2026-11-01", last_curated: "2026-12-31" })
  const recent = note("b/new", { last_curated: "2026-12-01" })
  assert.equal(articleDate(old), "2026-11-01")
  assert.deepEqual(
    articles([
      old,
      note("a/index"),
      note("index"),
      note("archives"),
      note("draft", { draft: "true" }),
      recent,
    ]).map((f) => f.slug),
    ["b/new", "a/old"],
  )
})

test("带空格的 YAML 结束行也必须移除，错误的头部不能回落到原文", () => {
  const data = note("游戏/笔记")
  const text = readingText(data, "---\r\ninternal: editor-only\r\n---  \r\n公开正文", new Map())
  assert.equal(text, "# 笔记\n\n公开正文\n")
  assert.throws(() => readingText(data, "---\ninternal: editor-only\n", new Map()), /元数据/)
})

test("首页导读和强调文本不显示编辑注释", async () => {
  const file = new VFile(
    "**这是开头<!--editor-only-->的重点。** 这是后续的公开文字。<!--editor-only-->",
  )
  file.data.frontmatter = { title: "示例", date: "2026-12-25" }
  const processor = remark().use(JournalIntro().markdownPlugins!({} as never))
  await processor.run(processor.parse(file), file)
  assert.equal(file.data.journalIntro?.[0].emphasis, "这是开头的重点。")
  assert.doesNotMatch(JSON.stringify(file.data.journalIntro), /editor-only/)
})
