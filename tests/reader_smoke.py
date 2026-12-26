"""对已启动的本地站点做阅读和收藏回归，只使用独立的无头浏览器上下文。"""
from __future__ import annotations

import argparse
import json
import re
import traceback
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import Page, expect, sync_playwright


def check_reading(page: Page) -> None:
    # 跟随系统的切换不应自动写成用户偏好。
    for scheme in ("dark","light"):
        page.emulate_media(color_scheme=scheme)
        expect(page.locator("html")).to_have_attribute("saved-theme",scheme)
    assert page.evaluate("localStorage.getItem('theme')") is None
    page.locator(".subject-directory > summary").click()
    directory=page.locator(".subject-directory li a")
    hrefs=directory.evaluate_all("links=>links.map(a=>a.href)")
    assert hrefs and len(hrefs)==len(set(hrefs))
    page.locator(".subject-directory > summary").click()
    page.locator('.journal-filters [data-topic="AI"]').click()
    expect(page.locator(".journal-item:visible").first).to_be_visible()
    page.locator('.journal-filters [data-topic=""]').click()
    page.locator(".layout-choice").select_option("two")
    page.locator(".journal-lead h1 a").click()
    expect(page.locator(".reader-tools")).to_be_visible()
    expect(page.locator(".right .toc")).to_be_visible()
    print("已进入双栏文章，检查阅读工具", flush=True)
    page.locator(".reader-tools summary").click()
    page.locator("[data-copy-source]").click()
    expect(page.locator(".reader-tools [role=status]")).to_contain_text("已复制")
    text = page.evaluate("window.testMarkdown")
    assert text.startswith("# ") and "visibility:" not in text and "[[" not in text
    page.evaluate("window.testCopyDenied = true")
    page.locator("[data-copy-source]").click()
    expect(page.locator(".reader-tools textarea")).to_have_value(text)
    page.locator(".reader-tools summary").click()
    page.locator(".graph-container").scroll_into_view_if_needed()
    print("阅读工具验证通过，检查页尾图谱", flush=True)
    expect(page.locator(".graph-container canvas")).to_have_count(1)
    page.evaluate("""() => {for(const theme of ['dark','light']) {
        document.dispatchEvent(new CustomEvent('themechange',{detail:{theme}}))
    }}""")
    expect(page.locator(".graph-container canvas")).to_have_count(1)
    page.locator(".global-graph-icon").click()
    expect(page.locator(".global-graph-outer.active canvas")).to_have_count(1)
    expect(page.locator(".graph-container canvas")).to_have_count(1)
    page.keyboard.press("Escape")
    expect(page.locator(".global-graph-outer.active")).to_have_count(0)
    page.locator(".darkmode").click()
    expect(page.locator("html")).to_have_attribute("saved-theme", "dark")
    page.keyboard.press("Control+k")
    search = page.locator(".search-bar")
    expect(search).to_be_visible()
    search.fill("Unity")
    expect(page.locator(".results-container a").first).to_be_visible()
    page.keyboard.press("Escape")
    expect(search).to_be_hidden()
    page.locator(".desktop-explorer").click()
    expect(page.locator(".explorer-content")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator(".explorer-content")).to_be_hidden()
    page.locator(".site-menu").get_by_text("存档", exact=True).click()
    expect(page.locator(".journal-archive li").first).to_be_visible()
    page.locator(".site-menu").get_by_text("首页", exact=True).click()
    expect(page.locator(".layout-choice")).to_have_value("two")
    page.locator(".layout-choice").select_option("one")
    print("文章、目录、复制与手动回退、图谱、搜索、归档通过", flush=True)


def check_daily(page: Page) -> None:
    page.locator(".site-menu").get_by_text("GitHub 日报", exact=True).click()
    filters = page.locator(".daily-filters")
    expect(filters).to_be_visible()
    rows = page.locator(".daily-ranking tbody tr:visible")
    total = rows.count()
    assert total > 0
    filters.get_by_role("searchbox").fill("zz_missing_8494")
    expect(rows).to_have_count(0)
    filters.get_by_role("button", name="清空筛选").click()
    expect(rows).to_have_count(total)
    filters.get_by_label("排序方式").select_option("rank")
    assert rows.first.locator("td").nth(4).inner_text() == "1"
    if filters.get_by_role("checkbox").is_visible():
        filters.get_by_role("checkbox").check()
        assert rows.count() and rows.evaluate_all(
            "rows=>rows.every(r=>/^\\d+$/.test(r.cells[5].textContent.trim()))"
        )
    filters.get_by_role("button", name="清空筛选").click()
    expect(rows).to_have_count(total)
    print("日报筛选、清空、排序通过", flush=True)


def check_collections(page: Page) -> None:
    page.locator(".site-menu").get_by_text("收藏中心", exact=True).click(no_wait_after=True)
    page.wait_for_url("**/collections/", wait_until="domcontentloaded")
    expect(page.locator(".directory-list > a")).to_have_count(3)
    expect(page.locator("html")).to_have_attribute("saved-theme", "dark")
    page.locator('.directory-list a[href="/weread/"]').click(no_wait_after=True)
    expect(page.locator(".book-card")).to_have_count(24)
    page.locator(".full-intro summary").first.click()
    expect(page.locator(".full-intro[open] p").first).to_be_visible()
    page.keyboard.press("/")
    expect(page.locator("#searchInput")).to_be_focused()
    page.locator("#searchInput").fill("zz_missing_8494")
    expect(page.locator("#emptyState")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator(".book-card")).to_have_count(24)
    page.locator("#statusFilter").select_option("finished")
    expect(page.locator(".book-card").first).to_contain_text("已读完")
    page.locator("[data-reset-collection]").click()
    page.locator('.pagination-controls [data-page="2"]').first.click()
    expect(page.locator("#paginationInfo")).to_contain_text("第 2")
    print("微信读书搜索、空态、重置、翻页通过", flush=True)

    page.locator('nav a[href="/bilibili/"]').click()
    for tab in ("follows", "uploaders", "collections"):
        page.locator(f'[data-tab="{tab}"]').click()
        expect(page.locator(".book-card").first).to_be_visible()
    page.locator('[data-mode="complete"]').click()
    page.locator(".nested-wrap summary").first.click()
    expect(page.locator(".nested-wrap[open] .nested-video").first).to_be_visible()
    page.locator('[data-tab="owned"]').click()
    page.locator(".more-tools summary").click()
    page.locator("#newListInput").fill("本地回归")
    page.locator("#createListButton").click()
    page.locator(".local-block summary").first.click()
    page.locator(".js-tags").first.fill("测试，学习")
    page.locator(".js-note").first.fill("示例笔记")
    page.locator(".js-list").first.select_option("本地回归")
    expect(page.locator(".js-status").first).to_be_visible()
    page.locator(".js-status").first.select_option("later")
    page.reload()
    page.locator(".more-tools summary").click()
    page.locator("#listFilter").select_option("本地回归")
    expect(page.locator(".book-card")).to_have_count(1)
    with page.expect_download() as result:
        page.locator("#exportButton").click()
    backup = json.loads(result.value.path().read_text(encoding="utf-8"))
    assert "示例笔记" in backup["notes"].values()
    assert "later" in backup["statuses"].values()
    assert ["测试", "学习"] in backup["tags"].values()
    assert len(backup["lists"]["本地回归"]) == 1
    print("B 站四种栏目、分集、分组、备注、刷新与备份通过", flush=True)

    page.locator('nav a[href="/github-collections/"]').click()
    expect(page.locator(".collection-card")).to_have_count(24)
    page.locator("#repoGrid button").first.click()
    page.reload()
    page.locator("#pendingOnly").check()
    expect(page.locator(".collection-card")).to_have_count(1)
    with page.expect_download() as result:
        page.locator("#exportReading").click()
    links = result.value.path().read_text(encoding="utf-8").splitlines()
    assert len(links) == 1 and links[0].startswith("https://github.com/")
    page.locator("[data-reset-collection]").click()
    page.locator("#nextPage").click()
    expect(page.locator("#pageSummary")).to_contain_text("第 2")
    snapshot = page.request.get(page.url + "repos.json").json()
    missing = next((r for r in snapshot["repos"] if r.get("unavailable")), None)
    if missing:
        page.locator("#searchInput").fill(missing["name"])
        expect(page.locator("#repoGrid h3 a")).to_have_count(0)
        expect(page.locator("#repoGrid h3")).to_contain_text("原链接不可用")
        page.locator("#repoGrid button").first.click()
        with page.expect_download() as result:
            page.locator("#exportReading").click()
        assert result.value.path().read_text(encoding="utf-8").splitlines() == links
    page.locator(".brand").click()
    expect(page.locator(".journal-home")).to_be_visible()
    expect(page.locator("html")).to_have_attribute("saved-theme", "dark")
    print("GitHub 待看、导出、失效链接、回到博客通过", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8168)
    parser.add_argument("--browser", type=Path, help="指定已安装的 Chromium 或无头浏览器")
    args = parser.parse_args()
    host = f"http://127.0.0.1:{args.port}"
    with sync_playwright() as runner:
        channel = None if Path(runner.chromium.executable_path).exists() else "chrome"
        browser = (runner.chromium.launch(executable_path=args.browser, headless=True)
                   if args.browser else runner.chromium.launch(channel=channel, headless=True))
        context = browser.new_context(viewport={"width": 1366, "height": 920}, color_scheme="light")
        # 不写入用户系统剪贴板，分别模拟允许和拒绝复制。
        context.add_init_script("""Object.defineProperty(navigator, "clipboard", {
          value: {writeText: async text => {
            if (window.testCopyDenied) throw new Error("copy denied")
            window.testMarkdown=text
          }}
        })""")
        page = context.new_page()
        page.set_default_timeout(20000)
        expect.set_options(timeout=20000)
        errors = []
        outside = set()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("response", lambda r: errors.append((r.status, urlsplit(r.url).path))
                if r.status >= 400 else None)
        def block_external(route):
            outside.add(urlsplit(route.request.url).netloc)
            route.abort()
        context.route(re.compile(r"^https?://(?!" + re.escape(urlsplit(host).netloc) + r"/)"), block_external)
        try:
            page.goto(host + "/")
            print("已加载本地首页", flush=True)
            check_reading(page)
            check_daily(page)
            check_collections(page)
            for path in ("/", "/weread/", "/bilibili/", "/github-collections/", "/collections/"):
                page.goto(host + path)
                for width in (320, 390, 768, 1024, 1366):
                    page.set_viewport_size({"width": width, "height": 820})
                    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), (path, width)
            assert not errors, errors
            assert not outside, outside
            print("五档屏宽通过。无外部请求、页面异常或 HTTP 错误。", flush=True)
        except Exception:
            print("故障页", page.url, "浏览器异常", errors, flush=True)
            traceback.print_exc(limit=4)
            raise
        finally:
            context.close()
            browser.close()


if __name__ == "__main__":
    main()
