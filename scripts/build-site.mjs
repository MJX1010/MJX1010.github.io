import { spawnSync } from "node:child_process"
import { cpSync, existsSync } from "node:fs"
import { createServer } from "node:http"
import { dirname, join, resolve } from "node:path"
import { parseArgs } from "node:util"
import { fileURLToPath } from "node:url"
import serve from "serve-handler"

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const { values } = parseArgs({
  options: { serve: { type: "boolean" }, port: { type: "string", default: "8168" } },
})
const port = Number(values.port)
if (values.serve && (!Number.isInteger(port) || port < 1024 || port > 65535))
  throw new Error("本地端口必须在 1024 到 65535 之间")
// Quartz 会清空指定目录。每次分配未使用的路径，避免覆盖别的预览或用户的 public。
const out = "_temp/site-" + Date.now() + "-" + process.pid
if (existsSync(join(root, out))) throw new Error("输出目录已被占用")
function run(program, ...args) {
  const result = spawnSync(program, args, {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, QUARTZ_READER_LOCAL: "1" },
  })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
run(process.execPath, "scripts/github-daily.mjs", "--check")
run(process.execPath, "quartz/bootstrap-cli.mjs", "build", "-o", out, "--concurrency=3")
run(process.execPath, "scripts/publish_collections.mjs", "--output", out)
// 仅本地预览自带公式字体与复制脚本，页面无需访问 CDN 或生产统计服务。
for (const name of [
  "dist/katex.min.css",
  "dist/contrib/copy-tex.min.js",
  "dist/fonts",
  "LICENSE",
]) {
  cpSync(
    join(root, "node_modules/katex", name),
    join(root, out, "static/katex", name.replace(/^dist\//, "")),
    { recursive: true },
  )
}
run(
  process.platform === "win32" ? "python" : "python3",
  "-B",
  "scripts/publication_guard.py",
  "--artifact",
  out,
)
const target = resolve(root, out)
console.log("静态站点已生成　" + target)
if (values.serve) {
  const server = createServer((req, res) =>
    serve(req, res, { public: target, directoryListing: false, cleanUrls: true }),
  )
  server.listen(port, "127.0.0.1", () => console.log("本地预览　http://127.0.0.1:" + port + "/"))
}
