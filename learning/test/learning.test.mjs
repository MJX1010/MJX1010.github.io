import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { randomUUID } from "node:crypto"
import test from "node:test"
import { activities, ages, playTopics, renderArticle } from "../catalog.mjs"
import { openRecords } from "../records.mjs"

test("每项活动都有固定插画、来源和三步玩法，每个月龄都能按四个主题找到内容", () => {
  assert.equal(new Set(activities.map((item) => item.id)).size, activities.length)
  assert.equal(ages.length, 7)
  assert.equal(playTopics.length, 4)
  for (const age of ages) {
    const items = activities.filter((item) => item.age === age)
    assert.ok(items.length >= (age === "9–11" ? 8 : 4))
    assert.deepEqual(new Set(items.map((item) => item.topic)), new Set(playTopics))
  }
  for (const item of activities) {
    assert.ok(existsSync(new URL("../web/art/" + item.id + ".webp", import.meta.url)))
    assert.equal(new URL(item.reference.url).protocol, "https:")
    assert.equal(item.steps.length, 3)
    for (const value of [
      item.title,
      item.summary,
      ...item.steps,
      item.materials,
      item.together,
      item.observe,
    ]) {
      assert.ok(value.trim())
    }
  }
})

test("重复提交只记录一次，撤销时仅影响指定的那次陪玩", (t) => {
  const db = openRecords(":memory:")
  t.after(() => db.close())
  const play = { token: randomUUID(), item: "voice-turns", parent: "爸爸", reaction: "笑了" }
  const second = { ...play, token: randomUUID(), parent: "妈妈" }
  db.play(play)
  db.play(play)
  db.play(second)
  assert.equal(db.snapshot().plays.length, 2)
  db.undo(play.token, "cloth-book")
  assert.equal(db.snapshot().plays.length, 2)
  db.undo(play.token, play.item)
  db.undo(play.token, play.item)
  const snapshot = db.snapshot()
  assert.equal(snapshot.plays.length, 1)
  assert.equal(snapshot.plays[0].token, second.token)
  assert.equal(snapshot.age, "9–11")
})

test("折叠答案、图表和文章互链在安全渲染后仍可用", () => {
  const body = [
    "[[读书/认知边界/示例|上一篇]]",
    '<figure><div style="display:grid;position:fixed">数据</div></figure>',
    "<details open><summary>答案</summary><p>内容</p></details>",
    "<script>unexpected()</script>",
    '<img src="https://example.org/image.png" onerror="unexpected()">',
    '<a href="javascript:unexpected()">无效链接</a>',
  ].join("\n\n")
  const html = renderArticle(body, new Map([["示例", "read/sample"]]))
  assert.match(html, /<a href="#read\/sample">上一篇<\/a>/)
  assert.match(html, /<details><summary>答案<\/summary>/)
  assert.match(html, /display:grid/)
  assert.doesNotMatch(html, /script|unexpected|position:fixed|<img/)
})
