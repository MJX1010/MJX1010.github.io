import type { QuartzComponent, QuartzComponentProps } from "./types"
import type { QuartzPluginData } from "../plugins/vfile"
import { pathToRoot } from "../util/path"
import {
  articleDate,
  articles,
  dailyFolder,
  hasReadingSource,
  isDaily,
  journalLink,
  latestDaily,
  subjects,
} from "../util/journal"
import Content from "./pages/Content"
// @ts-ignore Quartz bundles browser entry points as script strings.
import script from "./scripts/journal.inline"
// @ts-ignore
import dailyScript from "./scripts/daily.inline"

const Article = Content()
const learning = "读书/认知边界/index"

export const Masthead: QuartzComponent = ({ fileData, allFiles }) => {
  const slug = fileData.slug!
  const daily = latestDaily(allFiles)
  const links = [
    ["首页", "index", slug === "index"],
    ["存档", "archives", slug === "archives"],
    ["GitHub 日报", daily?.slug ?? dailyFolder + "index", slug.startsWith(dailyFolder)],
    ["认知边界", learning, slug.startsWith("读书/认知边界/")],
  ] as const
  return (
    <>
      <a href="#reader-main" class="reader-skip">
        跳至正文
      </a>
      <div aria-hidden="true" class="reading-progress" />
      <a class="site-brand" href={pathToRoot(slug)}>
        MJX1010 <span>知识库</span>
      </a>
      <nav class="site-menu" aria-label="站点导航">
        {links.map(([label, path, active]) => (
          <a href={journalLink(fileData, path)} aria-current={active ? "page" : undefined}>
            {label}
          </a>
        ))}
        <a data-router-ignore href="/collections/">
          收藏中心
        </a>
      </nav>
      <select class="layout-choice" aria-label="阅读版式">
        <option value="one">单栏精读</option>
        <option value="two">双栏目录</option>
      </select>
    </>
  )
}
Masthead.beforeDOMLoaded = `try {
  if(localStorage.getItem("reading-layout")==="two")document.documentElement.dataset.columns="two"
} catch {}`
Masthead.afterDOMLoaded = [script, dailyScript]

export const ReadingTools: QuartzComponent = ({ fileData }) => {
  if (!hasReadingSource(fileData) || fileData.slug === "index" || fileData.slug === "archives")
    return null
  const url = journalLink(fileData, fileData.slug! + ".md")
  return (
    <details class="reader-tools">
      <summary>阅读工具</summary>
      <div>
        <button type="button" data-copy-source={url}>
          复制 Markdown
        </button>
        <a href={url} data-router-ignore>
          查看 Markdown
        </a>
        <a href={journalLink(fileData, "llms.txt")} data-router-ignore>
          Agent 索引
        </a>
        <span role="status"></span>
        <textarea aria-label="可手动复制的 Markdown 原文" readOnly hidden />
      </div>
    </details>
  )
}

export const ReadingGuide: QuartzComponent = ({ fileData }) => {
  const description = fileData.frontmatter?.description
  if (
    !description ||
    !fileData.toc?.length ||
    fileData.slug === "index" ||
    fileData.slug?.endsWith("/index") ||
    isDaily(fileData)
  )
    return null
  return (
    <aside class="reading-guide">
      <strong>这篇文章读什么</strong>
      <p>{description}</p>
    </aside>
  )
}

function topics(files: QuartzPluginData[], from: QuartzPluginData) {
  const grouped = new Map<string, number>()
  for (const file of files) {
    const category = file.slug!.split("/")[0]
    grouped.set(category, (grouped.get(category) ?? 0) + 1)
  }
  return (
    <aside class="journal-topics">
      <h2>文章分类</h2>
      <div>
        {subjects.map(
          ([key, label]) =>
            grouped.has(key) && (
              <a href={journalLink(from, key + "/index")}>
                {label}
                <span>{grouped.get(key)}</span>
              </a>
            ),
        )}
      </div>
      <div>
        <a href={journalLink(from, "资源/笔记整理索引")}>笔记整理索引</a>
        <a href={journalLink(from, "llms.txt")} data-router-ignore>
          Agent 阅读入口 <span>llms.txt</span>
        </a>
      </div>
    </aside>
  )
}

function Archive(props: QuartzComponentProps) {
  const files = articles(props.allFiles)
  return (
    <div class="journal-archive">
      <div>
        <Article {...props} />
        <ul>
          {files.map((item) => (
            <li>
              <time dateTime={articleDate(item)}>{articleDate(item)}</time>
              <a href={journalLink(props.fileData, item.slug!)}>{item.frontmatter!.title}</a>
            </li>
          ))}
        </ul>
      </div>
      {topics(files, props.fileData)}
    </div>
  )
}

function Home(props: QuartzComponentProps) {
  const { fileData, allFiles } = props
  const files = articles(allFiles)
  const daily = files.find(isDaily)
  const [lead, ...others] = files.filter((f) => !isDaily(f))
  if (!lead) return <Article {...props} />
  const url = journalLink(fileData, lead.slug!)
  const quiz = lead.toc?.find((entry) => entry.text.includes("自测"))
  const folder = lead.slug!.split("/").slice(0, -1)
  const feed = [["", "全部"], subjects[1], subjects[0], subjects[2]]
  return (
    <>
      <div class="journal-home">
        <section class="journal-lead">
          <div class="journal-byline">
            <a href={journalLink(fileData, folder.join("/") + "/index")}>{folder.at(-1)}</a>
            <span>{lead.frontmatter!.tags?.filter((t) => t !== folder.at(-1))[0]}</span>
            <time dateTime={articleDate(lead)}>{articleDate(lead)}</time>
          </div>
          <h1>
            <a href={url}>{lead.frontmatter!.title}</a>
          </h1>
          {lead.journalIntro?.length ? (
            lead.journalIntro.map(({ text, emphasis }) => (
              <p>
                {emphasis && <strong>{emphasis}</strong>}
                {text}
              </p>
            ))
          ) : (
            <p>{lead.frontmatter!.description}</p>
          )}
          <div class="journal-more">
            <a href={url}>阅读全文 →</a>
            {quiz && <a href={url + "#" + quiz.slug}>先做{quiz.text}</a>}
          </div>
        </section>
        {daily && (
          <section class="journal-daily">
            <div class="journal-byline">
              <a href={journalLink(fileData, dailyFolder + "index")}>GitHub 日报</a>
              <time dateTime={articleDate(daily)}>{articleDate(daily)}</time>
            </div>
            <h2>
              <a href={journalLink(fileData, daily.slug!)}>
                {daily.frontmatter!.title.replace(/^GitHub 日报｜/, "")}
              </a>
            </h2>
            <p>{daily.frontmatter!.description}</p>
            <a href={journalLink(fileData, daily.slug!)}>查看本期项目排行 →</a>
          </section>
        )}
        <section class="journal-feed">
          <div class="journal-line">
            <h2>近期文章</h2>
            <a href={journalLink(fileData, "archives")}>全部文章 →</a>
          </div>
          <div class="journal-filters" role="group" aria-label="按主题筛选近期文章">
            {feed.map(([key, title]) => (
              <button type="button" aria-pressed={!key} data-topic={key}>
                {title}
              </button>
            ))}
          </div>
          <div aria-live="polite">
            {feed.map(([key, title]) => {
              const group = others.filter((f) => !key || f.slug!.startsWith(key + "/")).slice(0, 5)
              return (
                <div data-feed={key} hidden={!!key}>
                  {!group.length && <p>这个主题暂时没有其他文章。</p>}
                  {group.map((item) => (
                    <div class="journal-item">
                      <h3>
                        <a href={journalLink(fileData, item.slug!)}>{item.frontmatter!.title}</a>
                      </h3>
                      <time dateTime={articleDate(item)}>
                        {articleDate(item).slice(5).replace("-", " / ")}
                      </time>
                      <p>{item.frontmatter!.description}</p>
                    </div>
                  ))}
                  {key && (
                    <a class="all-subject" href={journalLink(fileData, key + "/index")}>
                      浏览{title}全部内容 →
                    </a>
                  )}
                </div>
              )
            })}
          </div>
        </section>
        {topics(files, fileData)}
      </div>
      <details class="subject-directory">
        <summary>按专题浏览全部入口</summary>
        {subjects.map(([key, label]) => {
          const group = files.filter((entry) => entry.slug!.startsWith(key + "/"))
          return (
            group.length > 0 && (
              <section>
                <h2>
                  <a href={journalLink(fileData, key + "/index")}>{label}</a>
                </h2>
                <ul>
                  {group.map((entry) => (
                    <li>
                      <a href={journalLink(fileData, entry.slug!)}>{entry.frontmatter!.title}</a>
                    </li>
                  ))}
                </ul>
              </section>
            )
          )
        })}
        <div class="journal-more">
          <a href="/collections/" data-router-ignore>
            收藏中心
          </a>
          <a href="/weread/" data-router-ignore>
            微信读书
          </a>
          <a href="/bilibili/" data-router-ignore>
            B 站收藏
          </a>
          <a href="/github-collections/" data-router-ignore>
            GitHub 收藏
          </a>
        </div>
      </details>
    </>
  )
}

export const JournalContent: QuartzComponent = (props) => {
  switch (props.fileData.slug) {
    case "index":
      return <Home {...props} />
    case "archives":
      return <Archive {...props} />
    default:
      return <Article {...props} />
  }
}

export const ArticleDate: QuartzComponent = ({ fileData }) => {
  const day = articleDate(fileData)
  return day ? (
    <time class="journal-date" dateTime={day}>
      {fileData.frontmatter?.date ? "" : "最近整理　"}
      {day}
    </time>
  ) : null
}
