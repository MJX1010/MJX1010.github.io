const paths = {
  star: "M6 3h12a1 1 0 0 1 1 1v17l-7-4.8L5 21V4a1 1 0 0 1 1-1Z",
  leaf: "M4 19C0 7 13 8 20 3c2 12-3 19-13 15m-4 3c3-5 7-8 12-10",
  book: "M12 21c-2-2-6-3-10-2V4c3-1 7 0 10 2 3-2 7-3 10-2v15c-4-1-8 0-10 2V6",
  history: "M3 5v5h5 M3 10a9 9 0 1 1 1 7 M12 7v5l3 2",
  search: "M19 10.5a8 8 0 1 1-16 0 8 8 0 0 1 16 0M17 17l5 5",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2",
  next: "M4 12h16m-7-7 7 7-7 7",
  refresh: "M21 4v6h-6M3 20v-6h6M21 10a9 9 0 0 0-16-4M3 14a9 9 0 0 0 16 4",
  x: "M6 6l12 12M18 6 6 18",
  tick: "M4 12l5 5L20 6",
}
const $ = (id) => document.getElementById(id)
function icon(key) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[key] + '"/></svg>'
}
document.querySelectorAll("[data-icon]").forEach((element) => {
  element.outerHTML = icon(element.dataset.icon)
})

const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[ch],
  )

const stages = {
  "0–2": "熟悉声音与面孔",
  "3–5": "触摸和回应",
  "6–8": "跟着目光探索",
  "9–11": "轮流与寻找",
  "12–17": "物品和名称",
  "18–23": "模仿与扮演",
  "24–35": "配对和讲故事",
}
const allSections = ["family", "study", "saved", "history", "pictures"]
const themes = {
  family: "按月龄探索",
  study: "自学专题",
  saved: "我的收藏",
  history: "家庭记录",
  pictures: "插画与换图",
}
const articleLabels = { play: "亲子启蒙", read: "成人自学" }
const clock = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Etc/GMT+8",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

let catalog
let state
let items = new Map()
let tab = "family"
let topic = ""
let slide = 0
let parent = ""
let reaction = ""
let activeItem
let saving = false
let noticeTimer
let retryAction
let loadNumber = 0
let articleRequest = 0
let pendingPlay = null
let events
let syncRequest = 0
let syncAfterSave = false
const dialog = $("detail")

function dateText(at) {
  return clock.format(at)
}

function image(id, className, priority = false) {
  const key = encodeURIComponent(id)
  return `<img class="${className}" src="/picture/${key}" data-key="${key}" alt="" loading="${priority ? "eager" : "lazy"}" decoding="async">`
}

// 损坏或刚移走的替换图不会遮掉内置插画。
document.addEventListener(
  "error",
  (event) => {
    const img = event.target
    if (!(img instanceof HTMLImageElement) || !img.dataset.key) return
    if (img.getAttribute("src").startsWith("/picture/")) {
      img.src = "/builtin/" + img.dataset.key
      const status = img.closest(".card")?.querySelector("[data-art-status]")
      if (status) status.textContent = "替换图不可用，已恢复内置插画"
    }
  },
  true,
)

function localSetting(key, value) {
  try {
    if (value !== undefined) localStorage.setItem(key, value)
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function setFont(large) {
  document.body.classList.toggle("grown", large)
  document.querySelector("[data-font]").setAttribute("aria-pressed", String(large))
}

async function api(path, data, method = "PUT") {
  const request = { cache: "no-store", signal: AbortSignal.timeout(12000) }
  if (data) {
    request.method = method
    request.headers = { "Content-Type": "application/json", "X-Zhiya": "1" }
    request.body = JSON.stringify(data)
  }
  const res = await fetch("/api/" + path, request)
  if (!res.ok) {
    const problem = await res.json().catch(() => null)
    throw new Error(problem?.error || "学习馆暂时不可用")
  }
  return res.json()
}

function notify(message, retry = null) {
  clearTimeout(noticeTimer)
  retryAction = retry
  $("notice").hidden = true
  $("dialogNotice").hidden = true
  const node = dialog.open ? $("dialogNotice") : $("notice")
  node.innerHTML = escape(message) + (retry ? "<button data-retry>重试</button>" : "")
  node.hidden = false
  if (!retry) noticeTimer = setTimeout(() => (node.hidden = true), 2200)
}

function choices(options, selected, key) {
  return options
    .map(
      (text) =>
        `<button data-${key}="${escape(text)}" aria-pressed="${text === selected}">${escape(text)}</button>`,
    )
    .join("")
}

function filters(values, current, type, allLabel) {
  const options = ["", ...values]
  return options
    .map((value) => {
      const label = value ? (type === "age" ? value + " 个月" : value) : allLabel
      return `<button data-filter="${type}" data-value="${escape(value)}" class="${value === current ? "active" : ""}" aria-pressed="${value === current}">${escape(label)}</button>`
    })
    .join("")
}

function ageLabel(item) {
  return item.kind === "play" ? item.age + " 个月" : item.date || "成人自学"
}

function historyFor(item) {
  return state.plays.filter((row) => row.item === item.id)
}

function played(item) {
  return item.kind === "play" ? historyFor(item)[0]?.at : state.read[item.id]
}

function card(item) {
  const family = item.kind === "play"
  const position = (family ? catalog.playTopics : catalog.studyTopics).indexOf(item.topic)
  const saved = state.saved.includes(item.id)
  const last = played(item)
  const key = escape(item.id)
  let detail = escape(item.summary)
  if (tab === "history" && last) {
    const record = family ? historyFor(item)[0] : null
    detail = record
      ? escape([record.parent, record.reaction].filter(Boolean).join(" · ")) +
        "<br>" +
        dateText(last)
      : "读完于 " + dateText(last)
  }
  const status = last
    ? `<span class="done">${icon("tick")}${family ? "玩过 " + historyFor(item).length + " 次" : "已读"}</span>`
    : icon("next")
  return `<article class="card">
    ${image(item.id, "cover")}
    <button class="pocket" aria-label="${saved ? "取消收藏" : "收藏"}${escape(item.title)}" aria-pressed="${saved}" data-save="${key}">${icon("star")}</button>
    <div class="cardbody">
      <div class="topline"><span class="tag t${position}">${escape(item.topic)}</span><span>${escape(ageLabel(item))}</span></div>
      <h3><button data-open="${key}">${escape(item.title)}</button></h3>
      <p>${detail}</p>
      <div class="cardfoot"><span class="meta">${icon("clock")}${item.minutes} 分钟</span>${status}</div>
    </div>
  </article>`
}

function imageCard(item) {
  const file = catalog.custom[item.id]
  const name = file || item.id + ".webp"
  return `<article class="card">
    ${image(item.id, "cover")}
    <div class="image-label">
      <small data-art-status>${file ? "家庭替换图" : "内置插画"} · ${item.kind === "play" && item.age ? item.age + " 个月" : articleLabels[item.kind]}</small>
      <h3>${escape(item.title)}</h3>
      <code class="file-id">${escape(name)}</code>
      <button class="text-link" data-copy="${escape(name)}">复制文件名</button>
    </div>
  </article>`
}

function isMatch(item, query) {
  const terms = [
    item.title,
    item.summary,
    item.topic,
    articleLabels[item.kind],
    item.age,
    stages[item.age],
    item.materials,
    item.steps?.join(" "),
    item.observe,
    item.together,
    item.search,
  ]
  if (tab === "pictures") terms.push(item.id)
  return terms.join(" ").toLowerCase().includes(query)
}

function listItems(query) {
  let rows = [...items.values()]
  if (tab === "pictures") {
    rows.unshift(
      { id: "family-home", title: "一家三口 · 亲子封面", kind: "play" },
      { id: "adult-home", title: "成人自学封面", kind: "read" },
    )
  }
  if (tab === "saved") rows = state.saved.map((id) => items.get(id)).filter(Boolean)
  if (tab === "history") rows = rows.filter(played).sort((a, b) => played(b) - played(a))
  if (query) return rows.filter((item) => isMatch(item, query))
  if (tab === "family")
    rows = catalog.activities.filter((item) => !state.age || item.age === state.age)
  if (tab === "study") rows = catalog.reading
  if (!topic) return rows
  return rows.filter(
    (item) =>
      (tab === "family" || tab === "study" ? item.topic : articleLabels[item.kind]) === topic,
  )
}

function renderHero(rows) {
  const family = tab === "family"
  const date = new Date(Date.now() - 8 * 3600000)
  const dayOfYear = Math.floor((date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86400000)
  const start = family ? dayOfYear % rows.length : 0
  const current = rows[(start + slide) % rows.length]
  $("hero").innerHTML = `
    ${image(family ? "family-home" : "adult-home", "hero-art", true)}
    <div class="heroCopy">
      <div class="label">${icon("sun")}${family ? "今日亲子活动" : "今日阅读"}<i></i>${family ? ageLabel(current) : escape(current.topic)}<i></i>${current.minutes} 分钟</div>
      <h1>${escape(current.title)}</h1>
      <p>${escape(current.summary)}</p>
      <div class="actions">
        <button class="primary" data-open="${escape(current.id)}">${family ? "查看玩法" : "开始阅读"}${icon("next")}</button>
        ${rows.length > 1 ? `<button class="next" data-next>${icon("refresh")}${family ? "换一个" : "换一篇"}</button>` : ""}
      </div>
    </div>`
}

function galleryIntro() {
  return `<p>把完成的图片放进本机仓库的 <code>private/zhiyalearning/images/</code>，按卡片文件名保存后点「刷新内容」。同名时依次选用 WebP、PNG、JPG、JPEG，移出替换图即可恢复默认插画。</p>
    <p>首页建议 2∶1，卡片建议 16∶9。原始家庭参考照片请单独放在 <code>private/zhiyalearning/references/</code>，仅在需要重绘时使用。</p>
    <button class="text-link" data-refresh>${icon("refresh")} 刷新内容</button>`
}
function emptyState(searching) {
  const label = searching
    ? "没找到相符的内容"
    : tab === "saved"
      ? "还没有收藏"
      : tab === "history"
        ? "还没有学习记录"
        : "当前分类暂无内容"
  const action = searching
    ? '<button class="primary" data-clear>清空搜索</button>'
    : '<button class="primary" data-tab="family">浏览亲子活动</button>'
  return `<div class="empty"><h3>${label}</h3>${action}</div>`
}

function render() {
  if (!catalog || !state) return
  const query = $("query").value.toLowerCase().trim()
  const rows = listItems(query)
  const family = tab === "family"
  const discover = family || tab === "study"
  document.body.classList.toggle("adult", tab === "study")
  document.body.classList.toggle("pictures", tab === "pictures")
  for (const nav of document.querySelectorAll("button[data-tab]:not(.brand)")) {
    nav.classList.toggle("active", nav.dataset.tab === tab)
    nav.setAttribute("aria-pressed", String(nav.dataset.tab === tab))
  }
  $("hero").hidden = !discover || !!query || !rows.length
  if (!$("hero").hidden) renderHero(rows)
  $("familybar").hidden = !family || !!query
  $("companions").innerHTML = choices(catalog.parents, parent, "parent")
  $("section").textContent = query ? "搜索结果" : themes[tab]
  $("count").textContent =
    (family && !query && state.age ? stages[state.age] + " · " : "") +
    rows.length +
    (query
      ? " 项"
      : family
        ? " 个活动"
        : tab === "study"
          ? " 篇文章"
          : tab === "pictures"
            ? " 张插画"
            : " 项")
  if (!query && tab === "study" && catalog.hasRoadmap) {
    $("guide").innerHTML =
      '<button class="text-link" data-open="roadmap">Android 与 iOS 游戏性能学习路线 →</button>'
  } else if (tab === "pictures") $("guide").innerHTML = galleryIntro()
  else $("guide").replaceChildren()
  $("guide").hidden = !$("guide").childElementCount
  $("ages").hidden = !family || !!query
  $("themes").hidden = !!query
  $("ages").innerHTML = filters(catalog.ages, state.age, "age", "全部月龄")
  const options = family
    ? catalog.playTopics
    : tab === "study"
      ? catalog.studyTopics
      : Object.values(articleLabels)
  $("themes").innerHTML = filters(
    options,
    topic,
    "topic",
    family ? "全部活动" : tab === "study" ? "全部文章" : "全部",
  )
  $("cards").innerHTML = rows.length
    ? rows.map(tab === "pictures" ? imageCard : card).join("")
    : emptyState(!!query)
  $("guidance").textContent = family
    ? "先读玩法，再放下屏幕和宝宝一起玩。"
    : tab === "history"
      ? "记录时间按 UTC−08:00 显示。"
      : "知芽 · 家庭学习馆"
  for (const el of document.querySelectorAll(".chips .active")) {
    const p = el.parentElement
    if (
      el.offsetLeft < p.scrollLeft ||
      el.offsetLeft + el.offsetWidth > p.scrollLeft + p.clientWidth
    ) {
      p.scrollLeft = el.offsetLeft - (p.clientWidth - el.offsetWidth) / 2
    }
  }
}

function bookmarkButton(item) {
  const saved = state.saved.includes(item.id)
  return `<button class="next" data-save="${escape(item.id)}" aria-pressed="${saved}">${icon("star")}${saved ? "取消收藏" : "收藏"}</button>`
}

function headerLabel(label, minutes) {
  return `<div class="label">${escape(label)}<i></i>约 ${minutes} 分钟</div>`
}

function updateParents() {
  $("companions").innerHTML = choices(catalog.parents, parent, "parent")
  if (!$("who") || activeItem?.kind !== "play") return
  $("who").innerHTML = choices(catalog.parents, parent, "parent")
  $("feedbacks").innerHTML = choices(catalog.reactions, reaction, "reaction")
  $("relay").textContent =
    parent === catalog.parents[2]
      ? activeItem.together
      : parent
        ? parent + "跟着她的节奏来，一次示范一个动作，留出等待的时间。"
        : "爸爸、妈妈可以单独陪玩，也可以两个人一起。"
}

function activityHistory(item) {
  const history = historyFor(item)
  const latest = history[0]
  if (!latest) return ""
  const historyRows = history
    .map(
      (row) =>
        `<li class="historynote"><div>${escape(row.parent)}${row.reaction ? " · " + escape(row.reaction) : ""}<span>${dateText(row.at)}</span></div></li>`,
    )
    .join("")
  return `<h3>陪玩记录 · 共 ${history.length} 次</h3><ul class="history-list" aria-label="全部陪玩记录" tabindex="0">${historyRows}</ul>
      <button class="text-link" data-undo="${escape(latest.token)}">撤销最近一次</button>`
}

function renderPlay(item) {
  $("sheet").innerHTML = `
    ${headerLabel(item.age + " 个月 · " + item.topic, item.minutes)}
    <h2 id="lesson">${escape(item.title)}</h2><p>${escape(item.summary)}</p>
    ${image(item.id, "play-banner", true)}
    <h3>开始前</h3><p>${escape(item.materials)}</p>
    <h3>和她这样玩</h3><ol>${item.steps.map((step) => "<li>" + escape(step) + "</li>").join("")}</ol>
    <div class="note"><strong>留意她的回应</strong><p>${escape(item.observe)}</p></div>
    <p>大人全程陪在身边。她转开、烦躁或犯困时就停下来，先照顾她的需要。月龄和时长只供选活动时参考。</p>
    <p><a href="${escape(item.reference.url)}" target="_blank" rel="noopener noreferrer">${escape(item.reference.label)} ↗</a></p>
    <h3>这次谁陪她玩？</h3>
    <div class="people" id="who" role="group" aria-label="陪玩人"></div>
    <p id="relay" class="note"></p>
    <h3>她的回应（选填）</h3>
    <div class="reactions" id="feedbacks" role="group" aria-label="她的回应"></div>
    <div class="actions">
      <button class="primary" data-play>${icon("tick")}记录这次陪玩</button>
      ${bookmarkButton(item)}
    </div>
    <div id="activityHistory">${activityHistory(item)}</div>`
  updateParents()
}

function readActions(item) {
  if (item.id === "roadmap") return ""
  return `<div class="actions">
    <button class="primary" data-read>${icon("tick")}${state.read[item.id] ? "撤销已读" : "标为已读"}</button>
    ${bookmarkButton(item)}
  </div>`
}

async function openDetail(id, remember = true) {
  const item = items.get(id)
  if (!item && id !== "roadmap") {
    notify("内容已变动，请刷新学习馆")
    return
  }
  const request = ++articleRequest
  activeItem = item
  reaction = ""
  pendingPlay = null
  $("dialogNotice").hidden = true
  dialog.classList.toggle("reading", item?.kind !== "play")
  if (remember) {
    const target = "#" + (item?.kind === "play" ? "play/" : "read/") + encodeURIComponent(id)
    if (dialog.open) history.replaceState({ detail: true }, "", target)
    else history.pushState({ detail: true }, "", target)
  }
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  if (item?.kind === "play") {
    renderPlay(item)
    return
  }
  $("sheet").innerHTML = '<h2 id="lesson">正在打开文章…</h2>'
  try {
    const value = await api("article/" + encodeURIComponent(id))
    if (request !== articleRequest || !dialog.open) return
    activeItem = value
    // 正文已经在服务端按 HTML 白名单清洗。标题、日期等单独做文本转义。
    $("sheet").innerHTML = `
      ${headerLabel((value.id === "roadmap" ? "学习路线" : value.topic) + " · " + value.date, value.minutes)}
      <h2 id="lesson">${escape(value.title)}</h2>
      <article class="prose">${value.html}</article>${readActions(value)}`
    dialog.scrollTop = 0
  } catch (error) {
    if (request !== articleRequest) return
    $("sheet").innerHTML = `<h2 id="lesson">暂时无法打开文章</h2><p>${escape(error.message)}</p>
      <button class="primary" data-open="${escape(id)}">重新读取</button>`
  }
}

function closeDetail() {
  if (!dialog.open) return
  articleRequest++
  dialog.close()
  activeItem = null
  pendingPlay = null
  $("sheet").replaceChildren()
  $("dialogNotice").hidden = true
  if (history.state?.detail) history.back()
  else history.replaceState(null, "", "#" + tab)
}

function goToTab(name) {
  tab = allSections.includes(name) ? name : "family"
  topic = ""
  slide = 0
  $("query").value = ""
  $("query").placeholder =
    tab === "pictures"
      ? "搜索插画或文件名"
      : tab === "saved"
        ? "搜索我的收藏"
        : tab === "history"
          ? "搜索家庭记录"
          : "搜索活动和文章"
  render()
  window.scrollTo(0, 0)
}

function followAddress(initial = false) {
  let address
  try {
    address = decodeURIComponent(location.hash.slice(1))
  } catch {
    address = "family"
  }
  const match = /^(play|read)\/(.+)$/.exec(address)
  if (match) {
    goToTab(match[1] === "read" ? "study" : "family")
    openDetail(match[2], false)
    return
  }
  if (dialog.open) {
    articleRequest++
    dialog.close()
    $("sheet").replaceChildren()
    activeItem = null
  }
  // 弹窗关闭和浏览器返回都能到达这里。同栏目保留筛选、搜索词和滚动位置。
  if (initial || (address || "family") !== tab) goToTab(address)
}

async function load(refresh = false) {
  const request = ++loadNumber
  if (!refresh) $("loading").hidden = false
  try {
    const [data, progress] = await Promise.all([api("catalog"), api("state")])
    if (request !== loadNumber) return
    catalog = data
    state = progress
    const lastParent = localSetting("zhiya-parent")
    if (!parent && data.parents.includes(lastParent)) parent = lastParent
    items = new Map([...catalog.activities, ...catalog.reading].map((item) => [item.id, item]))
    $("workspace").hidden = false
    $("loading").hidden = true
    if (refresh) {
      render()
      notify("已刷新文章、插画与家庭记录")
    } else followAddress(true)
    if (catalog.live && !events && window.EventSource) {
      events = new EventSource("/api/changes")
      events.onmessage = syncRecords
    }
  } catch {
    if (request !== loadNumber) return
    if (refresh) notify("刷新失败，上次内容仍可查看", () => load(true))
    else
      $("loading").innerHTML =
        '<h2>学习馆暂时无法打开</h2><p>请检查本机服务是否正在运行。</p><button class="primary" data-start>重新加载</button>'
  }
}

async function save(path, body, message, method = "PUT") {
  if (saving) return
  saving = true
  const original = activeItem?.id
  const request = articleRequest
  loadNumber++
  const button = document.querySelector("#sheet .primary")
  if (button) button.disabled = true
  try {
    state = await api(path, body, method)
    const sameItem = dialog.open && request === articleRequest && original === activeItem?.id
    if (path === "age") slide = 0
    if (sameItem) {
      if (path === "saved") {
        const bookmark = $("sheet").querySelector("[data-save]")
        if (bookmark) bookmark.outerHTML = bookmarkButton(activeItem)
      } else closeDetail()
    }
    render()
    notify(message)
  } catch {
    notify("保存失败，请检查连接。", () => save(path, body, message, method))
  } finally {
    if (button) button.disabled = false
    saving = false
    if (syncAfterSave) {
      syncAfterSave = false
      syncRecords()
    }
  }
}

function playToken() {
  // 手机通过家庭内网 HTTP 访问时，浏览器可能只提供 getRandomValues。
  if (crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
}

function recordPlay() {
  if (!parent) {
    $("relay").textContent = "先选一下这次陪她玩的人。"
    $("who").querySelector("button").focus()
    return
  }
  if (!pendingPlay) {
    pendingPlay = { token: playToken(), item: activeItem.id, parent, reaction }
  }
  save("play", pendingPlay, "已记入家庭记录")
}

async function copyName(button) {
  try {
    await navigator.clipboard.writeText(button.dataset.copy)
    notify("文件名已复制")
  } catch {
    const selection = window.getSelection()
    selection.selectAllChildren(button.parentElement.querySelector("code"))
    notify("文件名已选中，可手动复制")
  }
}

document.addEventListener("click", (event) => {
  const link = event.target.closest(".prose a[href^='#']")
  if (link) {
    event.preventDefault()
    const target = link.getAttribute("href").slice(1)
    if (target.startsWith("read/")) openDetail(decodeURIComponent(target.slice(5)))
    else if (target === "study") {
      closeDetail()
    }
    return
  }
  const button = event.target.closest("button")
  if (!button || button.disabled) return
  const data = button.dataset
  if ("start" in data) return load()
  if ("retry" in data) return retryAction?.()
  if (!catalog) return
  if ("close" in data) return closeDetail()
  if ("refresh" in data) return load(true)
  if (data.tab) {
    history.replaceState(null, "", "#" + data.tab)
    goToTab(data.tab)
    return
  }
  if ("font" in data) {
    const large = !document.body.classList.contains("grown")
    setFont(large)
    localSetting("zhiya-large", String(large))
    return
  }
  if ("parent" in data || "reaction" in data) {
    if (data.parent) {
      parent = data.parent
      localSetting("zhiya-parent", parent)
    } else reaction = reaction === data.reaction ? "" : data.reaction
    pendingPlay = null
    updateParents()
    return
  }
  if (data.open) return openDetail(data.open)
  if ("next" in data) slide++
  if (data.filter === "age") {
    if (data.value === state.age) return
    return save(
      "age",
      { age: data.value },
      data.value ? "已切换到 " + data.value + " 个月" : "显示全部月龄",
    )
  }
  if (data.filter === "topic") {
    topic = data.value
    slide = 0
  }
  if ("clear" in data) {
    $("query").value = ""
    topic = ""
    $("query").focus()
  }
  if (data.save) {
    const enabled = !state.saved.includes(data.save)
    return save("saved", { item: data.save, enabled }, enabled ? "已收藏" : "已取消收藏")
  }
  if ("play" in data) return recordPlay()
  if (data.undo)
    return save("play", { item: activeItem.id, token: data.undo }, "已撤销这次陪玩", "DELETE")
  if ("read" in data) {
    const enabled = !state.read[activeItem.id]
    return save("read", { item: activeItem.id, enabled }, enabled ? "已记为读完" : "已撤销已读")
  }
  if (data.copy) return copyName(button)
  render()
})

$("query").addEventListener("input", render)
dialog.addEventListener("cancel", (event) => {
  event.preventDefault()
  closeDetail()
})
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) closeDetail()
})
window.addEventListener("popstate", () => {
  if (catalog) followAddress()
})
async function syncRecords() {
  if (!catalog || document.hidden) return
  if (saving) {
    syncAfterSave = true
    return
  }
  const generation = loadNumber
  const request = ++syncRequest
  try {
    const fresh = await api("state")
    if (saving || generation !== loadNumber || request !== syncRequest) return
    if (JSON.stringify(state) === JSON.stringify(fresh)) return
    state = fresh
    render()
    // 另一台设备写入时只刷新状态，保留正在填写的回应、阅读位置和已展开的答案。
    if (!dialog.open || !activeItem) return
    if (activeItem.kind === "play" && $("activityHistory")) {
      $("activityHistory").innerHTML = activityHistory(activeItem)
      const bookmark = $("sheet").querySelector("[data-save]")
      if (bookmark) bookmark.outerHTML = bookmarkButton(activeItem)
    } else {
      const actions = $("sheet").querySelector(".actions")
      if (actions) actions.outerHTML = readActions(activeItem)
    }
  } catch {
    if (request === syncRequest) notify("记录暂未同步", syncRecords)
  }
}
document.addEventListener("visibilitychange", syncRecords)
window.addEventListener("pageshow", (event) => {
  if (event.persisted) syncRecords()
})
setFont(localSetting("zhiya-large") === "true")
load()
