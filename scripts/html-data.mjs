// 只读取发布快照与公开排行榜中的节点，不运行外部脚本。
export function* elements(node, name) {
  if (node.tagName && (!name || node.tagName === name)) yield node
  for (const child of node.childNodes ?? []) yield* elements(child, name)
}

export const attribute = (node, name) => node?.attrs?.find((item) => item.name === name)?.value
export const hasClass = (node, name) =>
  attribute(node, "class")?.split(/\s+/).includes(name) ?? false
export const textOf = (node) => {
  if (!node) return ""
  if (node.nodeName === "#text") return node.value
  return (node.childNodes ?? []).map(textOf).join("")
}

export function escapeHTML(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}
