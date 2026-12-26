import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import {
  parseGitHub,
  parseTrendshift,
  snapshot,
  localDay,
  validateData,
} from "../scripts/github-trends.mjs"
import { generate, report, verifyEditionDates } from "../scripts/github-daily.mjs"

const day = "2026-12-25"
const at = "2026-12-26T05:30:00.000Z"
const repo = (name, n = 42) => `<article class="Box-row">
<h2><a href="/${name}">project</a></h2><p>用于测试的示例项目</p>
<span itemprop="programmingLanguage">C++</span>
<a href="/${name}/stargazers"><svg></svg> 1,023 </a>
<span class="counter float-sm-right">${n} stars today</span></article>`
const github = { at, html: repo("One/First") + repo("Two/Second", 501) }
const trendshift = {
  at,
  html: `<script type="application/ld+json">${JSON.stringify({
    "@type": "ItemList",
    numberOfItems: 2,
    itemListElement: [
      { position: 1, item: { name: "Other/Third" } },
      { position: 2, item: { name: "two/second" } },
    ],
  })}</script>`,
}

test("按固定偏移跨日，不借用另一天的榜单", async () => {
  assert.equal(localDay(new Date("2026-12-26T07:59:59Z")), day)
  assert.equal(localDay(new Date("2026-12-26T08:00:00Z")), "2026-12-26")
  assert.throws(() => validateData(snapshot(github), "2026-12-26"))
  await assert.rejects(generate({ date: "2026-02-31", offline: true }), /日期/)
  await assert.rejects(generate({ date: "2000-01-01", refresh: true }), /今天/)
  await assert.rejects(generate({ date: "2000-01-01", offline: true }), /缺少/)
})

test("按仓库全名匹配两榜，保留 GitHub 原顺序，日增量与累计值独立", () => {
  const data = snapshot(github, trendshift)
  assert.equal(data.projects[0].stars, 1023)
  assert.equal(data.projects[0].today, 42)
  assert.equal(data.projects[0].trendshift, undefined)
  assert.equal(data.projects[1].trendshift, 2)
  const text = report(day, data, {}).body
  assert.ok(text.indexOf("[Two/Second]") < text.indexOf("[One/First]"))
  assert.match(text, /501 \| 1,023 \| 2 \| 2/)
  assert.match(text, /543/)
  const phone = report(day, data, {}).markdown
  assert.match(phone, /### 1\. \[Two\/Second\]/)
  assert.match(phone, /今日新增 \+501/)
  assert.match(phone, /GitHub 第 2 名　Trendshift 第 2 名/)
  assert.doesNotMatch(phone, /\| 今日新增 \|/)
  assert.equal(data.projects[0].name, "One/First")
})

test("主源缺失、重复和格式变化都停止，交叉榜单为空时明确标为缺测", () => {
  assert.throws(() => parseGitHub(""))
  assert.throws(() => parseGitHub(repo("a/test") + repo("A/Test")))
  assert.throws(() => parseGitHub(repo("a/test").replace("stars today", "this week")))
  assert.throws(() => parseGitHub(repo("a/test").replace("1,023", "1,02")))
  assert.throws(() => parseGitHub(repo("a/b/c")))
  assert.throws(() => parseTrendshift("<p>暂时缺测</p>"))
  assert.throws(() =>
    parseTrendshift(trendshift.html.replace('"numberOfItems":2', '"numberOfItems":3')),
  )
  assert.match(report(day, snapshot(github), {}).body, /双榜情况未知/)
  const data = snapshot(github, trendshift)
  data.projects[0].trendshift = 2
  assert.throws(() => validateData(data, day))
})

test("人工导读与短评不会被快照描述覆盖，外部字段只能作为普通文本", () => {
  const data = snapshot(github)
  data.projects[0].description = "<script>alert(1)</script>|[点击](https://example.org/) [[来源]]"
  const result = report(
    day,
    data,
    { "Two/Second": "中文短评" },
    "# 手写标题\n\n保留这段摘要。\n\n## 第一节\n\n正文",
  )
  assert.match(result.body, /中文短评/)
  assert.match(result.markdown, /手写标题/)
  assert.doesNotMatch(result.body, /<script>|\[\[来源\]\]|https:\/\/example.org/)
  assert.doesNotMatch(result.markdown, /visibility:|last_curated:/)
  assert.match(result.siteMarkdown, /visibility: public/)
})

test("每期站内 Markdown 可从已归档快照与人工稿重现", async () => {
  const sources = readdirSync("github-daily/data").filter((name) => name.endsWith(".json"))
  assert.ok(sources.length > 0)
  for (const name of sources) {
    const date = name.slice(0, -5)
    const data = JSON.parse(readFileSync("github-daily/data/" + name, "utf8"))
    const md = readFileSync("content/资讯/GitHub日报/" + date + ".md", "utf8")
    const total = data.projects.reduce((s, r) => s + r.today, 0)
    assert.ok(md.includes("**" + total.toLocaleString("en-US") + "** 个 Star"))
    for (const p of data.projects) assert.ok(md.includes("](https://github.com/" + p.name + ")"))
    await generate({ date, check: true })
  }
})

test("静态榜单中的脚本和推广区域不会被当作上榜仓库", () => {
  const cards = parseGitHub("<script>throw new Error()</script><aside>ad</aside>" + repo("one/two"))
  assert.deepEqual(
    cards.map((item) => item.name),
    ["one/two"],
  )
})

test("对照榜跨越本地午夜时本次缺测，归档校验也拒绝跨日配对", () => {
  const late = { ...trendshift, at: "2026-12-26T08:00:00.000Z" }
  const unpaired = snapshot(github, late)
  assert.equal(unpaired.trendshiftAt, undefined)
  assert.ok(unpaired.projects.every((p) => !p.trendshift))
  assert.throws(
    () => validateData({ ...snapshot(github, trendshift), trendshiftAt: late.at }, day),
    /交叉榜单/,
  )
})

test("缺少快照的旧日报不能被核对命令静默忽略", () => {
  assert.doesNotThrow(() => verifyEditionDates([day], [day + ".md", "_index.md"]))
  assert.throws(() => verifyEditionDates([day], [day + ".md", "2001-01-01.md"]), /快照/)
  assert.throws(() => verifyEditionDates([], []), /快照/)
})

test("外部简介不能向 Quartz 写入高亮、标签或双链指令", () => {
  const data = snapshot(github)
  data.projects[0].description = "==<em>示例</em>== [[示例]]"
  const doc = report(day, data, {})
  assert.doesNotMatch(doc.body, /==|示例<|&#91;|&lt;em/)
  assert.match(doc.body, /用于测试的示例项目/)
})
