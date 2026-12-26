import { QuartzConfig } from "./quartz/cfg"
import * as Plugin from "./quartz/plugins"
import palette from "./quartz/styles/palette.json"
import { JournalContent } from "./quartz/components/Journal"
import { ReadingSources } from "./quartz/plugins/emitters/readingSources"
import { JournalIntro } from "./quartz/plugins/transformers/journalIntro"

/**
 * Quartz 4 Configuration
 *
 * See https://quartz.jzhao.xyz/configuration for more information.
 */
const config: QuartzConfig = {
  configuration: {
    pageTitle: "MJX1010 知识库",
    pageTitleSuffix: "",
    enableSPA: true,
    enablePopovers: true,
    analytics:
      process.env.QUARTZ_READER_LOCAL === "1"
        ? null
        : {
            provider: "plausible",
          },
    locale: "zh-CN",
    baseUrl: "mjx1010.github.io",
    ignorePatterns: ["private", "_meta", "templates", ".obsidian"],
    defaultDateType: "modified",
    theme: {
      fontOrigin: "local",
      cdnCaching: true,
      typography: {
        header: "Schibsted Grotesk",
        body: "Source Sans Pro",
        code: "IBM Plex Mono",
      },
      colors: palette,
    },
  },
  plugins: {
    transformers: [
      Plugin.FrontMatter(),
      JournalIntro(),
      Plugin.CreatedModifiedDate({
        priority: ["frontmatter", "git", "filesystem"],
      }),
      Plugin.SyntaxHighlighting({
        theme: {
          light: "github-light",
          dark: "github-dark",
        },
        keepBackground: false,
      }),
      Plugin.ObsidianFlavoredMarkdown({ enableInHtmlEmbed: false }),
      Plugin.GitHubFlavoredMarkdown(),
      Plugin.TableOfContents(),
      Plugin.CrawlLinks({ markdownLinkResolution: "shortest" }),
      Plugin.Description(),
      Plugin.Latex({ renderEngine: "katex" }),
    ],
    filters: [Plugin.RemoveDrafts(), Plugin.PublicVisibility()],
    emitters: [
      Plugin.AliasRedirects(),
      Plugin.ComponentResources(),
      Plugin.ContentPage({ pageBody: JournalContent }),
      ReadingSources(),
      Plugin.FolderPage(),
      Plugin.TagPage(),
      Plugin.ContentIndex({
        enableSiteMap: true,
        enableRSS: true,
      }),
      Plugin.Assets(),
      Plugin.Static(),
      Plugin.Favicon(),
      Plugin.NotFoundPage(),
      // 本地阅读不依赖分享卡片，也无需为其联网下载字体。
      ...(process.env.QUARTZ_READER_LOCAL === "1" ? [] : [Plugin.CustomOgImages()]),
    ],
  },
}

export default config
