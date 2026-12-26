import { PageLayout, SharedLayout } from "./quartz/cfg"
import * as Component from "./quartz/components"
import { ArticleDate, Masthead, ReadingGuide, ReadingTools } from "./quartz/components/Journal"
import type { QuartzComponent } from "./quartz/components/types"

const withRelations = (component: QuartzComponent) =>
  Component.ConditionalRender({
    component,
    condition: ({ fileData }) =>
      !!fileData.relativePath && !["index", "archives"].includes(fileData.slug!),
  })

export const sharedPageComponents: SharedLayout = {
  head: Component.Head(),
  header: [],
  afterBody: [withRelations(Component.Graph()), withRelations(Component.Backlinks())],
  footer: Component.Footer({
    links: {
      "Agent 索引": "/llms.txt",
      RSS: "/index.xml",
      "Quartz 源码": "https://github.com/jackyzha0/quartz",
      "Discord Community": "https://discord.gg/cRFFHYye7t",
    },
  }),
}

const top = [
  Masthead,
  Component.Search(),
  Component.Darkmode(),
  Component.Explorer({ title: "目录" }),
]
const onNote = (component: QuartzComponent) =>
  Component.ConditionalRender({
    component,
    condition: ({ fileData }) => fileData.slug !== "index" && fileData.slug !== "archives",
  })
const title = Component.ConditionalRender({
  component: Component.ArticleTitle(),
  condition: ({ fileData }) => fileData.slug !== "index",
})
const crumbs = Component.Breadcrumbs({ rootName: "首页", showCurrentPage: false })

export const defaultContentPageLayout: PageLayout = {
  beforeBody: [
    onNote(crumbs),
    title,
    onNote(ArticleDate),
    onNote(Component.TagList()),
    ReadingTools,
    ReadingGuide,
  ],
  left: top,
  right: [onNote(Component.TableOfContents())],
}

export const defaultListPageLayout: PageLayout = {
  beforeBody: [crumbs, title, ArticleDate, ReadingTools],
  left: top,
  right: [Component.TableOfContents()],
}
