import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = join(root, "public");
const pages = [
  ["collections", "收藏中心", "collections/index.html"],
  ["weread", "微信读书", "weread-analysis/index.html"],
  ["bilibili", "B 站收藏", "bilibili-favorites/index.html"],
  ["github-collections", "GitHub Star", "collections/github-collections/index.html"],
];

function inject(html, marker, content, source, after = false) {
  const matches = [...html.matchAll(marker)];
  if (matches.length !== 1) throw new Error(`${source} needs exactly one ${marker} marker`);
  return html.replace(marker, (value) => after ? value + content : content + value);
}

for (const [route, , source] of pages) {
  let html = await readFile(join(root, source), "utf8");
  const links = pages.map(([path, label]) => {
    const active = path === route ? ' aria-current="page"' : "";
    const brand = path === "collections" ? ' class="collections-brand"' : "";
    return `<a href="/${path}/"${brand}${active}>${label}</a>`;
  });
  if (route !== "collections") {
    links.push('<a class="collections-jump" href="#library-browser">搜索与筛选</a>');
  }
  links.push('<a href="/">站点首页</a>');
  const navigation = `<nav class="collections-nav" aria-label="收藏导航"><div>${links.join("")}</div></nav>`;
  html = inject(html, /<\/head>/gi,
    '<link rel="stylesheet" href="/collections/assets/collections.css">\n', source);
  html = inject(html, /<body\b[^>]*>/gi, `\n${navigation}`, source, true);
  if (route !== "collections") {
    const toolbar = '<div class="collection-assist"><button type="button" class="collection-button" data-reset-collection>重置筛选</button><span class="collection-shortcuts">按 / 搜索 · Esc 清空关键词</span></div>';
    const anchor = route === "github-collections" ? /<p id="resultSummary">/g : /<div class="filter-pills" id="quickFilters">/g;
    html = inject(html, anchor, toolbar + "\n", source);
    html = inject(html, /<\/body>/gi,
      '<script type="module" src="/collections/assets/collections.js"></script>\n', source);
  }
  const destination = join(output, route, "index.html");
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, html, "utf8");
}
for (const path of [
  "collections/assets/collections.css",
  "collections/assets/collections.js",
  "collections/github-collections/catalog.js",
  "collections/github-collections/repos.json",
]) {
  const publishedPath = path.startsWith("collections/github-collections/")
    ? path.replace("collections/", "")
    : path;
  const destination = join(output, publishedPath);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(join(root, path), destination);
}
console.log("Published collection hub and three catalog routes.");
