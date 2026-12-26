(() => {
  const get = (id) => document.getElementById(id);
  const search = get("searchInput");
  const category = get("categoryFilter");
  const language = get("languageFilter");
  const sort = get("sortFilter");
  const active = get("activeOnly");
  const pending = get("pendingOnly");
  const summary = get("resultSummary");
  const grid = get("repoGrid");
  const previous = get("prevPage");
  const next = get("nextPage");
  const exportButton = get("exportReading");
  const source = get("catalog-source");
  const home = "https://github.com/";
  const key = "mjx1010.github-collections.reading-list.v1";
  const perPage = 24;
  const order = new Intl.Collator("zh-CN", { sensitivity: "base" });
  const date = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "medium" });
  const count = new Intl.NumberFormat("zh-CN");
  let reading = new Set();
  let page = 1;
  let persistent = true;

  try {
    const saved = JSON.parse(localStorage.getItem(key) || "[]");
    if (Array.isArray(saved)) reading = new Set(saved.filter((value) => typeof value === "string"));
  } catch {
    persistent = false;
  }

  function linkFor(repo, newTab = false) {
    const link = document.createElement(repo.unavailable ? "span" : "a");
    link.textContent = repo.name;
    if (repo.unavailable) {
      link.append("（原链接不可用）");
      return link;
    }
    link.href = home + repo.name;
    if (newTab) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    return link;
  }

  function populateOptions(select, values) {
    for (const value of [...new Set(values.filter(Boolean))].sort(order.compare)) {
      select.add(new Option(value, value));
    }
  }

  function initialize({ capturedAt, repos }) {
    const records = repos.map((repo) => ({
      ...repo,
      key: repo.name.toLowerCase(),
      matches: [repo.name, repo.description, repo.category, repo.language, ...repo.topics].join(" ").toLowerCase(),
    }));
    const recent = document.querySelector(".collection-recent");
    for (const repo of [...records].sort((a, b) => b.starredAt.localeCompare(a.starredAt)).slice(0, 6)) {
      const item = document.createElement("li");
      item.append(linkFor(repo));
      recent.append(item);
    }
    get("recent").hidden = !records.length;
    source.prepend(document.createTextNode(`${count.format(records.length)} 个公开仓库 · ${date.format(new Date(capturedAt))} 快照 · `));
    populateOptions(category, records.map((repo) => repo.category));
    populateOptions(language, records.map((repo) => repo.language));

    const exportable = (repo) => !repo.unavailable && reading.has(repo.key);

    function card(repo, focusedKey) {
      const node = get("repoCard").content.cloneNode(true);
      node.querySelector("h3").append(linkFor(repo, true));
      node.querySelector(".repo-description").textContent = repo.description;
      node.querySelector(".repo-description").hidden = !repo.description;
      node.querySelector(".repo-details").textContent = [
        repo.category, repo.language, count.format(repo.stars) + " Stars",
        date.format(new Date(repo.starredAt)) + " 加星", repo.archived ? "已归档" : "",
      ].filter(Boolean).join(" · ");
      const button = node.querySelector("button");
      const saved = reading.has(repo.key);
      button.textContent = saved ? "已加入待看" : "加入待看";
      button.setAttribute("aria-pressed", String(saved));
      button.setAttribute("aria-label", (saved ? "移出待看 " : "标记待看 ") + repo.name);
      if (repo.key === focusedKey) button.dataset.restoreFocus = "true";
      button.addEventListener("click", () => {
        if (reading.has(repo.key)) reading.delete(repo.key);
        else reading.add(repo.key);
        try {
          localStorage.setItem(key, JSON.stringify([...reading]));
        } catch {
          persistent = false;
        }
        render(repo.key);
        (grid.querySelector("[data-restore-focus]") || pending).focus({ preventScroll: true });
      });
      return node;
    }

    function render(focusedKey) {
      const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const field = sort.value;
      const results = records.filter((repo) => (
        (!category.value || repo.category === category.value)
        && (!language.value || repo.language === language.value)
        && (!active.checked || !repo.archived)
        && (!pending.checked || reading.has(repo.key))
        && terms.every((term) => repo.matches.includes(term))
      )).sort((a, b) => {
        const byName = order.compare(a.name, b.name);
        if (field === "name") return byName;
        if (field === "stars") return b.stars - a.stars || byName;
        return b[field].localeCompare(a[field]) || byName;
      });
      const last = Math.max(1, Math.ceil(results.length / perPage));
      page = Math.min(page, last);
      const start = (page - 1) * perPage;
      const visible = results.slice(start, start + perPage);
      summary.textContent = results.length
        ? `找到 ${count.format(results.length)} 个仓库，显示 ${start + 1}–${start + visible.length}。`
        : "没有匹配的仓库。可以清空关键词或重置筛选。";
      if (!persistent) summary.textContent += " 待看标记仅保留到关闭此页。";
      grid.replaceChildren(...visible.map((repo) => card(repo, focusedKey)));
      get("pagination").hidden = last < 2;
      get("pageSummary").textContent = `第 ${page} / ${last} 页`;
      previous.disabled = page <= 1;
      next.disabled = page >= last;
      exportButton.disabled = !records.some(exportable);
    }

    function resetPage() {
      page = 1;
      render();
    }

    search.addEventListener("input", resetPage);
    for (const control of [category, language, sort, active, pending]) {
      control.addEventListener("change", resetPage);
    }
    for (const [button, delta] of [[previous, -1], [next, 1]]) {
      button.addEventListener("click", () => {
        page += delta;
        render();
        summary.scrollIntoView({ block: "start" });
      });
    }

    exportButton.addEventListener("click", () => {
      const urls = records.filter(exportable).map((repo) => home + repo.name);
      const href = URL.createObjectURL(new Blob([urls.join("\n") + "\n"], { type: "text/plain;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = href;
      link.download = "github-reading-list.txt";
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    });
    render();
  }

  fetch("./repos.json")
    .then((response) => {
      if (!response.ok) throw new Error("GitHub Star snapshot could not be loaded");
      return response.json();
    })
    .then(initialize)
    .catch(() => {
      summary.textContent = "收藏暂时无法载入。可以刷新页面，或打开上方 GitHub 链接。";
    });
})();
