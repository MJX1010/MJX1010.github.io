import { createServer } from "node:http"
import { createReadStream, lstatSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { activities, ages, loadLibrary, playTopics, studyTopics } from "./catalog.mjs"
import { openRecords, parents, reactions } from "./records.mjs"
import { phoneMessage, phonePort, preparePhone } from "./mobile.mjs"

const web = fileURLToPath(new URL("./web/", import.meta.url))
const mime = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" }
const assets = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/style.css", ["style.css", "text/css; charset=utf-8"]],
])
const activityIds = new Set(activities.map((item) => item.id))
const defaultArt = new Set(readdirSync(join(web, "art")))
const fallbackArt = {
  游戏性能: "2026-12-24-mobile-frame-pacing",
  系统原理: "2026-12-25-main-thread-scheduling",
  思维方法: "2026-12-24-simpsons-paradox",
  "Unity 实践": "unity-ui",
}

function pictureFiles(images) {
  const pictures = new Map()
  for (const file of readdirSync(images, { withFileTypes: true })) {
    const parts = /^([\p{L}\p{N}_-]+)\.(webp|png|jpg|jpeg)$/u.exec(file.name)
    if (!parts || !file.isFile()) continue
    const [, id, format] = parts
    const previous = pictures.get(id)
    if (
      !previous ||
      Object.keys(mime).indexOf(format) < Object.keys(mime).indexOf(previous.format)
    ) {
      pictures.set(id, { file: file.name, format })
    }
  }
  return pictures
}

function json(res, status, response) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" })
  res.end(JSON.stringify(response))
}

function sendFile(req, res, filename, type, custom = false) {
  const stat = lstatSync(filename, { throwIfNoEntry: false })
  if (!stat?.isFile() || !stat.size) return json(res, 404, { error: "文件不可用" })
  if (!custom) {
    const etag = '"' + stat.size + "-" + stat.mtimeMs + '"'
    res.setHeader("ETag", etag)
    res.setHeader("Cache-Control", "private, no-cache")
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304)
      return res.end()
    }
  }
  res.writeHead(200, { "Content-Type": type, "Content-Length": stat.size })
  if (req.method === "HEAD") return res.end()
  const stream = createReadStream(filename)
  stream.on("error", () => res.destroy())
  res.on("close", () => stream.destroy())
  stream.pipe(res)
}

async function receive(req) {
  if (
    req.headers["x-zhiya"] !== "1" ||
    req.headers["content-type"]?.split(";")[0] !== "application/json"
  )
    return null
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 4096) return null
    chunks.push(chunk)
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"))
    return value && typeof value === "object" && !Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

function applyUpdate(method, path, body, state, reading) {
  const { item, enabled, age, parent, reaction, token } = body
  if (method === "PUT" && path === "/api/age" && (age === "" || ages.includes(age))) {
    state.setAge(age)
    return true
  }
  const isPlay = activityIds.has(item)
  const isRead = reading.some((note) => note.id === item)
  if (!isPlay && !isRead) return false
  if (
    path === "/api/play" &&
    isPlay &&
    typeof token === "string" &&
    /^[\da-f-]{36}$/i.test(token)
  ) {
    if (method === "DELETE") state.undo(token, item)
    else if (
      method === "PUT" &&
      parents.includes(parent) &&
      (reaction === "" || reactions.includes(reaction))
    ) {
      state.play(body)
    } else return false
    return true
  }
  if (method !== "PUT" || typeof enabled !== "boolean") return false
  if (path === "/api/saved") state.setFlag(item, "saved", enabled)
  else if (path === "/api/read" && isRead) state.setFlag(item, "read", enabled)
  else return false
  return true
}

export function createApp(libraryDirectory, database, phone = null) {
  const images = join(libraryDirectory, "images")
  const state = openRecords(database)
  const initial = loadLibrary(libraryDirectory)
  let readItems = initial.reading
  let overrides = pictureFiles(images)
  const watchers = new Set()

  async function respond(req, res, mobile) {
    res.setHeader("Cache-Control", "no-store")
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("Referrer-Policy", "no-referrer")
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin")
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    )
    const host = req.headers.host ?? ""
    // 端口决定是否要配对，手机端口始终要求凭据，即使请求声称来自本机。
    const expectedHost = mobile
      ? host === phone.host
      : /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)
    if (!expectedHost || (req.headers.origin && req.headers.origin !== "http://" + host)) {
      return json(res, 403, { error: "请使用知芽的本机入口或家庭二维码" })
    }
    let path
    try {
      path = decodeURIComponent(new URL(req.url, "http://localhost").pathname)
    } catch {
      return json(res, 400, { error: "地址格式有误" })
    }
    if (mobile) {
      if (req.method === "GET" && path === "/join") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        return res.end(
          '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>知芽 · 家庭连接</title><body>正在连接家庭学习馆…<script src="/join.js" defer></script></body></html>',
        )
      }
      if (req.method === "GET" && path === "/join.js") {
        return sendFile(req, res, join(web, "join.js"), "text/javascript; charset=utf-8")
      }
      if (req.method === "POST" && path === "/api/join") {
        const input = await receive(req)
        const session = phone.pair(input?.invitation)
        if (!session) return json(res, 403, { error: "二维码无效" })
        res.setHeader("Set-Cookie", session)
        return json(res, 200, { ok: true })
      }
      if (!phone.paired(req.headers.cookie)) {
        return phoneMessage(res, 401, "请用这部手机的浏览器扫描家里的知芽二维码，完成首次连接。")
      }
    }
    if (req.method === "GET" || req.method === "HEAD") {
      if (path === "/family-qr.png" && phone && !mobile) {
        res.writeHead(200, { "Content-Type": "image/png", "Content-Length": phone.qr.length })
        return res.end(phone.qr)
      }
      if (path === "/api/changes" && phone && req.method === "GET") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" })
        res.write("retry: 3000\ndata: refresh\n\n")
        watchers.add(res)
        res.on("close", () => watchers.delete(res))
        return
      }
      const asset = assets.get(path)
      if (asset) return sendFile(req, res, join(web, asset[0]), asset[1])
      if (path === "/health") return json(res, 200, { ok: true })
      if (path === "/api/catalog") {
        const library = loadLibrary(libraryDirectory)
        readItems = library.reading
        overrides = pictureFiles(images)
        const visible = [
          "family-home",
          "adult-home",
          ...activityIds,
          ...readItems.map((item) => item.id),
        ]
        const custom = Object.fromEntries(
          visible.filter((id) => overrides.has(id)).map((id) => [id, overrides.get(id).file]),
        )
        return json(res, 200, {
          activities,
          ages,
          playTopics,
          studyTopics,
          parents,
          reactions,
          custom,
          live: Boolean(phone),
          reading: readItems,
          hasRoadmap: library.hasRoadmap,
        })
      }
      if (path === "/api/state") return json(res, 200, state.snapshot())
      if (path.startsWith("/api/article/")) {
        // 读正文时重新检查可见性，避免笔记撤下后仍然返回旧正文。
        const note = loadLibrary(libraryDirectory).render(path.slice("/api/article/".length))
        return note ? json(res, 200, note) : json(res, 404, { error: "文章已撤下或暂时无法读取" })
      }
      const image = /^\/(picture|builtin)\/([\p{L}\p{N}_-]+)$/u.exec(path)
      if (image) {
        const [, source, key] = image
        const article = readItems.find((item) => item.id === key)
        if (!activityIds.has(key) && !article && key !== "family-home" && key !== "adult-home") {
          return json(res, 404, { error: "没有这个图片位置" })
        }
        const custom = overrides.get(key)
        if (source === "picture" && custom) {
          return sendFile(req, res, join(images, custom.file), mime[custom.format], true)
        }
        const fallback = defaultArt.has(key + ".webp") ? key : fallbackArt[article?.topic]
        if (fallback) return sendFile(req, res, join(web, "art", fallback + ".webp"), mime.webp)
      }
      return json(res, 404, { error: "没有这个内容" })
    }
    if ((req.method === "PUT" || req.method === "DELETE") && path.startsWith("/api/")) {
      const data = await receive(req)
      if (data && applyUpdate(req.method, path, data, state, readItems)) {
        for (const watcher of watchers) watcher.write("data: refresh\n\n")
        return json(res, 200, state.snapshot())
      }
      return json(res, 400, { error: "记录内容有误，请刷新页面后重试" })
    }
    return json(res, 405, { error: "请求方法不支持" })
  }

  const listener = (mobile) =>
    createServer((req, res) => {
      respond(req, res, mobile).catch((error) => {
        console.error("请求未完成", error.code || error.name)
        if (!res.headersSent) json(res, 500, { error: "暂时无法读写，请稍后重试" })
        else res.destroy()
      })
    })
  const server = listener(false)
  if (phone) server.mobile = listener(true)
  const keepAlive = phone
    ? setInterval(() => {
        for (const watcher of watchers) watcher.write(": heartbeat\n\n")
      }, 25000).unref()
    : null
  server.shutdown = () => {
    clearInterval(keepAlive)
    for (const watcher of watchers) watcher.end()
    if (server.mobile?.listening) server.mobile.close(() => server.close())
    else server.close()
  }
  server.once("close", () => state.close())
  return server
}

if (import.meta.main) {
  const phone = await preparePhone(process.env.ZHIYA_HOME_IP, "/data")
  const server = createApp("/library", "/data/family.sqlite", phone)
  server.listen(8787, "0.0.0.0", () => console.log("知芽已就绪，容器端口 8787"))
  server.mobile?.listen(phonePort, "0.0.0.0", () => console.log("家庭扫码入口已就绪"))
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => server.shutdown())
}
