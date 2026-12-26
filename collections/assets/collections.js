// 三个目录保留自己的数据、排序与本地状态。这里只处理共用的浏览操作。
const browser = document.getElementById("library-browser")
const search = browser?.querySelector('input[type="search"]')

if (search) {
  const reset = browser.querySelector("[data-reset-collection]")
  const summary = browser.querySelector("#resultSummary")
  const choices = browser.querySelectorAll(".toolrow select, .fields select")
  const checks = browser.querySelectorAll('.collection-catalog-options input[type="checkbox"]')

  function updateControls() {
    for (const button of browser.querySelectorAll(".tab-btn, .filter-pill")) {
      button.setAttribute("aria-pressed", String(button.classList.contains("is-active")))
    }
    const changed =
      search.value ||
      [...choices].some((el) => !el.hidden && el.selectedIndex > 0) ||
      [...checks].some((el) => el.checked) ||
      browser.querySelector('#quickFilters .is-active:not([data-mode="all"])')
    reset.hidden = !changed
  }

  search.setAttribute("aria-keyshortcuts", "/")
  document.addEventListener("keydown", (event) => {
    const target = event.target
    const editing =
      target instanceof HTMLElement &&
      (target.isContentEditable || target.matches("input, textarea, select"))
    if (event.key === "/" && !editing && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      search.focus()
      search.select()
    }
    if (event.key === "Escape" && target === search && search.value) {
      event.preventDefault()
      search.value = ""
      search.dispatchEvent(new Event("input", { bubbles: true }))
    }
  })

  reset.addEventListener("click", () => {
    search.value = ""
    for (const select of choices) select.selectedIndex = 0
    for (const checkbox of checks) checkbox.checked = false
    const all = browser.querySelector('#quickFilters [data-mode="all"]')
    if (all) all.click()
    else search.dispatchEvent(new Event("input", { bubbles: true }))
    search.focus()
    updateControls()
  })

  // 在目录自身完成过滤和结果渲染后同步按钮，不重置本地分组或备注。
  new MutationObserver(updateControls).observe(summary, { childList: true })
  search.addEventListener("input", updateControls)
  browser.addEventListener(
    "toggle",
    (event) => {
      const details = event.target
      if (details.matches("details.full-intro"))
        details.querySelector("summary").textContent = details.open ? "收起简介" : "展开简介"
    },
    true,
  )
  const first = document.querySelector("#extras details")
  const jump = browser.querySelector("#openMore")
  jump.addEventListener("click", (event) => {
    event.preventDefault()
    if (first && !first.hidden) {
      first.open = true
      first.querySelector("summary").focus()
    }
    document.getElementById("extras").scrollIntoView({ block: "start" })
  })
  const importLabel = browser.querySelector('label[for="importInput"]')
  importLabel?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      browser.querySelector("#importInput").click()
    }
  })
  updateControls()
}
