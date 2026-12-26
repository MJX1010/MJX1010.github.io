import { lstatSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import yaml from "js-yaml"
import MarkdownIt from "markdown-it"
import sanitizeHtml from "sanitize-html"

const markdown = new MarkdownIt({ html: true })
const activityData = JSON.parse(readFileSync(new URL("./activities.json", import.meta.url), "utf8"))
export const activities = activityData.activities.map(({ source, ...item }) => {
  const reference = activityData.sources[source]
  if (!reference || item.steps.length !== 3) throw new Error("活动缺少来源或步骤 " + item.id)
  return { ...item, kind: "play", reference }
})

export const ages = [...new Set(activities.map((item) => item.age))]
export const playTopics = [...new Set(activities.map((item) => item.topic))]
export const studyTopics = ["游戏性能", "Unity 实践", "系统原理", "思维方法"]

// 只从公开的专题原稿和明确选定的 Unity 笔记读取正文。
const unityNotes = [
  ["unity-ui", "Unity-UI与优化", "通过单变量实验定位 Canvas 重建和合批成本。"],
  ["unity-memory", "Unity-内存与性能优化笔记", "结合分配调用栈和快照，区分内存峰值、缓存与滞留。"],
  ["unity-assets", "Unity-热更新与资源配置工程化笔记", "沿资源依赖与版本记录排查构建和加载问题。"],
  ["unity-animation", "Unity-动画与Tween笔记", "比较 Animator、Timeline 与补间动画的适用场景。"],
  ["unity-audio", "Unity-FMOD音频接入笔记", "检查音频事件、Bank 和实例的生命周期。"],
]

const chartColor = [/^#[\da-f]{3,8}$/i, /^(white|transparent|var\(--(?:lightgray|highlight)\))$/]
const chartSize = [/^(?:\d*\.)?\d+(?:em|px|rem|%)?$/]
const allowedStyles = {
  "*": {
    color: chartColor,
    background: chartColor,
    display: [/^(grid|flex)$/],
    border: [/^1px solid var\(--lightgray\)$/],
    "border-top": [/^1px solid var\(--lightgray\)$/],
    "border-radius": chartSize,
    "font-weight": [/^\d{3}$/],
    "font-size": chartSize,
    "font-variant-numeric": [/^tabular-nums$/],
    "text-align": [/^(center|right|left)$/],
    "line-height": chartSize,
    "grid-template-columns": [
      /^(?:[\d.]+fr|auto)(?: (?:[\d.]+fr|auto)){1,9}$/,
      /^repeat\(10,minmax\(0,1fr\)\)$/,
    ],
    "align-items": [/^center$/],
    "justify-content": [/^space-between$/],
    gap: chartSize,
    "margin-top": chartSize,
    "margin-bottom": chartSize,
    "padding-top": chartSize,
    margin: [/^[.\d empx]+$/],
    padding: [/^[.\d empx]+$/],
  },
}

function cleanLink(tag, attributes) {
  const href = (attributes.href || "").trim()
  if (href.startsWith("#")) return { tagName: "a", attribs: { href } }
  if (/^https?:\/\//i.test(href)) {
    return { tagName: "a", attribs: { href, rel: "noopener noreferrer", target: "_blank" } }
  }
  return { tagName: "span", attribs: {} }
}

export function renderArticle(body, targets) {
  const linked = body.replace(/\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/g, (_, path, label) => {
    const name = path.split("/").at(-1)
    const text = markdown.utils.escapeHtml(label || name).replace(/[\[\]]/g, "\\$&")
    const target = targets.get(name)
    return target ? "[" + text + "](#" + target + ")" : text
  })
  return sanitizeHtml(markdown.render(linked), {
    allowedTags: [
      "p",
      "div",
      "span",
      "a",
      "strong",
      "b",
      "em",
      "i",
      "s",
      "ul",
      "ol",
      "li",
      "blockquote",
      "br",
      "hr",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "pre",
      "code",
      "details",
      "summary",
      "figure",
      "figcaption",
      "sub",
      "sup",
      "mark",
    ],
    allowedAttributes: {
      a: ["href", "rel", "target"],
      div: ["style"],
      span: ["style"],
      strong: ["style"],
      figure: ["style"],
      figcaption: ["style"],
      th: ["style"],
      td: ["style"],
      ol: ["start"],
    },
    allowedStyles,
    allowedSchemes: ["https", "http"],
    allowProtocolRelative: false,
    transformTags: { a: cleanLink },
  })
}

function readPublicNote(file) {
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile() || stat.size > 2 * 1024 * 1024) return null
  const text = readFileSync(file, "utf8")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
  const front = /^---\n([\s\S]*?)\n---[ \t]*\n/.exec(text)
  if (!front) return null
  const info = yaml.load(front[1], { schema: yaml.JSON_SCHEMA })
  if (info?.visibility !== "public" || !["verified", "reviewed"].includes(info.status)) return null
  if (
    String(info.draft).toLowerCase() === "true" ||
    String(info.publish).toLowerCase() === "false" ||
    typeof info.title !== "string" ||
    !info.title.trim()
  )
    return null
  const body = text.slice(front[0].length).trim()
  if (!body) return null
  return { info, body }
}

function classifyArticle(info, id) {
  const terms = [id, info.title, ...(Array.isArray(info.tags) ? info.tags : [])].join(" ")
  if (/统计推理|思维方法|因果推断|概率|决策/.test(terms)) return "思维方法"
  if (/CPU调度|系统原理|调度延迟|主线程|锁竞争|操作系统/.test(terms)) return "系统原理"
  return "游戏性能"
}

export function loadLibrary(base) {
  const notes = new Map()
  const targets = new Map([["_index", "study"]])
  const addNote = (folder, name, id, summary) => {
    let note
    try {
      note = readPublicNote(join(base, folder, name + ".md"))
    } catch (error) {
      if (error.code === "ENOENT") return
      if (error.name !== "YAMLException") throw error
      console.warn("跳过元数据不完整的笔记", name)
      return
    }
    if (!note) return
    const { info, body } = note
    const topic = folder === "unity" ? "Unity 实践" : classifyArticle(info, id)
    const description = summary || info.description || ""
    const plainText = body.replace(/<[^>]+>|https?:\/\/\S+/g, " ").replace(/\s+/g, " ")
    const tags = Array.isArray(info.tags) ? info.tags.filter((tag) => typeof tag === "string") : []
    const item = {
      id,
      kind: "read",
      title: info.title,
      topic,
      summary: typeof description === "string" ? description : "",
      date: String(info.date || info.last_curated || "").slice(0, 10),
      minutes: Math.max(1, Math.ceil(plainText.length / 380)),
    }
    notes.set(id, { item, body, search: tags.join(" ") + " " + plainText })
    targets.set(name, "read/" + encodeURIComponent(id))
  }
  const articles = readdirSync(join(base, "series"))
    .filter((name) => /^\d{4}-\d{2}-\d{2}-[\p{L}\p{N}_-]+\.md$/u.test(name))
    .sort()
    .reverse()
  for (const name of articles) {
    const id = name.replace(/\.md$/, "")
    addNote("series", id, id)
  }
  for (const [id, name, summary] of unityNotes) addNote("unity", name, id, summary)
  const reading = [...notes.values()].map((note) => ({ ...note.item, search: note.search }))
  addNote("series", "mobile-game-performance", "roadmap")
  return {
    reading,
    hasRoadmap: notes.has("roadmap"),
    render(id) {
      const note = notes.get(id)
      if (note) return { ...note.item, html: renderArticle(note.body, targets) }
    },
  }
}
