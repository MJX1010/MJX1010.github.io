// 同一段脚本用于 Quartz 和独立日报。原表格始终可读，增强失败时也有数据。
function enableDailyReport() {
  const article = document.querySelector<HTMLElement>("article.github-daily")
  if (!article || article.querySelector(".daily-filters")) return
  // 导读里也可能有对比表。仅增强含仓库指标的排行表。
  const table = Array.from(article.querySelectorAll("table")).find((table) => {
    const columns = table.tHead?.rows[0]?.cells
    return (
      columns?.length === 7 &&
      columns[2].textContent?.trim() === "今日新增" &&
      columns[5].textContent?.trim() === "Trendshift 排名"
    )
  })
  if (!table?.tBodies.length) return
  const body = table.tBodies[0]
  const rows = Array.from(body.rows)
  if (!rows.length || rows.some((row) => row.cells.length !== 7)) return
  const panel = document.createElement("div")
  panel.className = "daily-filters"
  panel.innerHTML = `
    <div class="daily-options">
      <input name="repository" type="search" autocomplete="off" spellcheck="false" aria-label="搜索项目或用途" placeholder="搜索项目或用途…">
      <select aria-label="编程语言"><option value="">全部语言</option></select>
      <select aria-label="排序方式">
        <option value="today">今日新增优先</option><option value="rank">GitHub 原顺序</option><option value="total">累计星数优先</option>
      </select>
      <label><input type="checkbox"> 只看双榜</label>
    </div>
    <div class="daily-summary"><span role="status"></span><button type="button" hidden>清空筛选</button></div>`
  const search = panel.querySelector<HTMLInputElement>("input[type=search]")!
  const [language, sort] = panel.querySelectorAll("select")
  const both = panel.querySelector<HTMLInputElement>("input[type=checkbox]")!
  const summary = panel.querySelector<HTMLElement>("[role=status]")!
  const reset = panel.querySelector("button")!
  const items = rows.map((row) => {
    const values = Array.from(row.cells, (cell) => cell.textContent?.trim() ?? "")
    const number = (value: string) => Number(value.replace(/[,＋+]/g, ""))
    return {
      row,
      language: values[1],
      today: number(values[2]),
      total: number(values[3]),
      rank: number(values[4]),
      both: /^\d+$/.test(values[5]),
      text: values.join(" ").toLowerCase(),
    }
  })
  if (items.some((item) => ![item.today, item.total, item.rank].every(Number.isFinite))) return
  const highest = Math.max(...items.map((i) => i.today), 1)
  for (const item of items)
    item.row.style.setProperty("--daily-share", (100 * item.today) / highest + "%")
  for (const value of [...new Set(items.map((i) => i.language))].sort()) {
    language.add(new Option(value, value))
  }
  both.parentElement!.hidden = !items.some((i) => i.both)
  function render() {
    const term = search.value.trim().toLowerCase()
    let visible = 0
    items.sort(
      (a, b) =>
        (sort.value === "rank"
          ? 0
          : sort.value === "total"
            ? b.total - a.total
            : b.today - a.today) || a.rank - b.rank,
    )
    for (const item of items) {
      item.row.hidden = !!(
        (term && !item.text.includes(term)) ||
        (language.value && item.language !== language.value) ||
        (both.checked && !item.both)
      )
      if (!item.row.hidden) visible++
      body.append(item.row)
    }
    summary.textContent = visible
      ? `显示 ${visible} / ${items.length} 个项目`
      : "没有匹配的项目。请换个关键词或清空筛选。"
    reset.hidden = !term && !language.value && !both.checked && sort.value === "today"
  }
  panel.addEventListener("input", render)
  reset.addEventListener("click", () => {
    search.value = language.value = ""
    sort.value = "today"
    both.checked = false
    render()
    search.focus()
  })
  const wrapper = table.closest(".table-container") ?? table
  wrapper.before(panel)
  table.classList.add("daily-ranking")
  render()
}
document.addEventListener("nav", enableDailyReport)
if (document.querySelector("body[data-offline]")) enableDailyReport()
