import { resolve } from "node:path"
import { QuartzFilterPlugin } from "../types"

export const PublicVisibility: QuartzFilterPlugin = () => ({
  name: "PublicVisibility",
  shouldPublish({ argv }, [, note]) {
    // 上游 Quartz 手册仍由开发预览构建。个人知识库使用显式公开标记。
    return resolve(argv.directory) === resolve("docs") ||
      note.data.frontmatter?.visibility === "public"
  },
})
