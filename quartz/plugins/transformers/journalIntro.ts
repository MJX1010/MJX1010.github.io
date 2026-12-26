import { toString } from "mdast-util-to-string"
import type { Root } from "mdast"
import type { QuartzTransformerPlugin } from "../types"

export const JournalIntro: QuartzTransformerPlugin = () => ({
  name: "JournalIntro",
  markdownPlugins: () => [
    () => (tree: Root, file) => {
      if (!file.data.frontmatter?.date) return
      const paragraphs: { text: string; emphasis?: string }[] = []
      for (const node of tree.children) {
        if (node.type === "heading" || paragraphs.length === 2) break
        if (node.type !== "paragraph" || node.children.some((child) => child.type === "link"))
          continue
        const text = toString(node, { includeHtml: false }).trim()
        if (text.length >= 12 && text.length <= 156 && !text.includes("[[")) {
          const start = node.children[0]
          const emphasis =
            start?.type === "strong" ? toString(start, { includeHtml: false }) : undefined
          paragraphs.push({ text: emphasis ? text.slice(emphasis.length) : text, emphasis })
        }
      }
      file.data.journalIntro = paragraphs
    },
  ],
})

declare module "vfile" {
  interface DataMap {
    journalIntro?: { text: string; emphasis?: string }[]
  }
}
