document.addEventListener("nav", () => {
  const root = document.documentElement
  const layout = document.querySelector<HTMLSelectElement>(".layout-choice")
  if (!layout) return
  const controller = new AbortController()
  const { signal } = controller
  window.addCleanup(() => controller.abort())

  layout.value = root.dataset.columns === "two" ? "two" : "one"
  layout.addEventListener(
    "change",
    () => {
      root.dataset.columns = layout.value
      try {
        localStorage.setItem("reading-layout", layout.value)
      } catch {
        // 存储不可用时仍允许本次切换。
      }
    },
    { signal },
  )

  const explorer = document.querySelector<HTMLElement>(".left .explorer")
  if (explorer) {
    const close = () => {
      explorer.classList.add("collapsed")
      explorer.setAttribute("aria-expanded", "false")
      document.documentElement.classList.remove("mobile-no-scroll")
    }
    close()
    const syncButtons = () => {
      for (const button of explorer.querySelectorAll(".explorer-toggle")) {
        button.setAttribute("aria-expanded", String(!explorer.classList.contains("collapsed")))
      }
    }
    syncButtons()
    explorer.addEventListener("click", () => queueMicrotask(syncButtons), { signal })
    document.addEventListener(
      "click",
      (e) => {
        if (!explorer.contains(e.target as Node) && !explorer.classList.contains("collapsed")) {
          close()
          syncButtons()
        }
      },
      { signal },
    )
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape" && !explorer.classList.contains("collapsed")) {
          close()
          syncButtons()
          explorer.querySelectorAll<HTMLButtonElement>(".explorer-toggle").forEach((b) => {
            if (b.offsetWidth) b.focus()
          })
        }
      },
      { signal },
    )
  }

  const filterButtons = document.querySelectorAll<HTMLButtonElement>(
    ".journal-filters [data-topic]",
  )
  for (const button of filterButtons) {
    button.addEventListener(
      "click",
      () => {
        for (const b of filterButtons) b.setAttribute("aria-pressed", String(b === button))
        for (const feed of document.querySelectorAll<HTMLElement>("[data-feed]"))
          feed.hidden = feed.dataset.feed !== button.dataset.topic
      },
      { signal },
    )
  }

  const tools = document.querySelector<HTMLElement>(".reader-tools")
  const copy = tools?.querySelector<HTMLButtonElement>("[data-copy-source]")
  if (tools && copy) {
    const feedback = tools.querySelector<HTMLElement>('[role="status"]')!
    const manual = tools.querySelector("textarea")!
    copy.addEventListener(
      "click",
      async () => {
        copy.disabled = true
        manual.hidden = true
        feedback.textContent = "正在读取…"
        try {
          const response = await fetch(copy.dataset.copySource!, { signal })
          if (!response.ok || response.headers.get("content-type")?.includes("text/html"))
            throw new Error("Markdown unavailable")
          const text = await response.text()
          if (signal.aborted) return
          try {
            await navigator.clipboard.writeText(text)
            feedback.textContent = "已复制 Markdown"
          } catch {
            manual.value = text
            manual.hidden = false
            manual.focus()
            manual.select()
            feedback.textContent = "已选中全文，请手动复制。"
          }
        } catch {
          if (!signal.aborted) feedback.textContent = "读取失败，请打开 Markdown 链接。"
        } finally {
          copy.disabled = false
        }
      },
      { signal },
    )
  }

  const bar = document.querySelector<HTMLElement>(".reading-progress")
  if (!bar || !tools) return
  const progress = () => {
    const end = root.scrollHeight - window.innerHeight
    bar.style.transform = `scaleX(${end > 0 ? Math.max(0, Math.min(1, window.scrollY / end)) : 0})`
  }
  window.addEventListener("scroll", progress, { signal, passive: true })
  const observer = new ResizeObserver(progress)
  observer.observe(document.body)
  window.addCleanup(() => observer.disconnect())
  progress()
})
