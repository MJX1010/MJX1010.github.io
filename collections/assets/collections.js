const browser = document.getElementById("library-browser");
const search = browser?.querySelector('input[type="search"]');
const reset = browser?.querySelector("[data-reset-collection]");
const summary = browser?.querySelector("#resultSummary");

if (summary) {
  summary.setAttribute("aria-live", "polite");
  summary.setAttribute("aria-atomic", "true");
}

if (search) {
  search.setAttribute("aria-label", "搜索当前收藏");
  search.setAttribute("aria-keyshortcuts", "/");

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const editing = target instanceof HTMLElement
      && (target.isContentEditable || target.matches("input, textarea, select"));
    if (event.key === "/" && !editing && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      search.focus();
      search.select();
    }
    if (event.key === "Escape" && target === search && search.value) {
      event.preventDefault();
      search.value = "";
      search.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });

  reset?.addEventListener("click", () => {
    search.value = "";
    for (const select of browser.querySelectorAll(".controls select, .collection-controls select")) {
      select.selectedIndex = 0;
    }
    for (const checkbox of browser.querySelectorAll('.collection-controls input[type="checkbox"]')) {
      checkbox.checked = false;
    }
    const all = browser.querySelector('#quickFilters [data-mode="all"]');
    if (all) all.click();
    else search.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
