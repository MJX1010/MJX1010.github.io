#!/usr/bin/env python3
"""Build a self-contained Bilibili favorites library HTML, visually matched to the WeRead page."""
from __future__ import annotations

import argparse
import html
import json
import re
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent


def esc(value) -> str:
    return html.escape(str(value if value is not None else ""), quote=True)


def extract_weread_css(weread_html: Path) -> str:
    if weread_html.is_file():
        text = weread_html.read_text(encoding="utf-8")
        match = re.search(r"<style>(.*?)</style>", text, re.S)
        if match:
            return match.group(1).rstrip()
    raise SystemExit("Cannot find WeRead CSS to reuse.")


def metric_card(label: str, value, note: str) -> str:
    return (
        f'<article class="metric-card"><div class="metric-label">{esc(label)}</div>'
        f'<div class="metric-value">{esc(value)}</div>'
        f'<div class="metric-note">{esc(note)}</div></article>'
    )


def bar_row(label: str, count: int, maximum: int) -> str:
    width = 0 if maximum <= 0 else max(4, round(100 * count / maximum))
    return (
        '<div class="bar-row"><div class="bar-meta">'
        f"<span>{esc(label)}</span><span>{esc(count)}</span></div>"
        f'<div class="bar"><div class="bar-fill" style="width:{width}%"></div></div></div>'
    )


def author_item(name: str, note: str, value) -> str:
    return (
        '<div class="author-item"><div>'
        f"<strong>{esc(name)}</strong><span>{esc(note)}</span></div>"
        f"<div>{esc(value)}</div></div>"
    )


def shelf_item(title: str, href: str, detail: str, tags: list[str], status: str | None = None) -> str:
    title_text = title or ""
    title_html = (
        f'<a href="{esc(href)}" target="_blank" rel="noopener noreferrer">{esc(title_text)}</a>'
        if href
        else esc(title_text)
    )
    tag_html = "".join(f'<span class="tag">{esc(tag)}</span>' for tag in tags if tag)
    status_html = (
        f'<span class="tag shelf-status">{esc(status)}</span>' if status else ""
    )
    return (
        f'<article class="shelf-book shelf-book-compact">'
        f'<div class="shelf-body">'
        f'<h4 title="{esc(title_text)}">{title_html}</h4>'
        f'<p class="shelf-meta"><span class="shelf-creator" title="{esc(detail)}">{esc(detail)}</span>'
        f"{status_html}</p>"
        f'<div class="shelf-tags">{tag_html}</div></div></article>'
    )


def embed_json(payload) -> str:
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    return text.replace("<", r"\u003c").replace(">", r"\u003e").replace("&", r"\u0026")


def build(library: dict, css: str, extra_css: str, app_js: str) -> str:
    counts = library["counts"]
    generated = library.get("generated_at") or datetime.now(ZoneInfo("Asia/Shanghai")).strftime("%Y-%m-%d %H:%M:%S")
    inventoried = library.get("inventoried_at") or "2026-12-01"
    categories = library.get("category_counts_collections") or {}
    cat_items = sorted(categories.items(), key=lambda kv: (-kv[1], kv[0]))
    cat_max = cat_items[0][1] if cat_items else 1

    top_ups = sorted(
        library.get("uploaders") or [],
        key=lambda u: (-(u.get("subscribed_collections") or 0), -(u.get("owned_favorite_videos") or 0), u.get("name") or ""),
    )[:8]

    owned_videos = [video for folder in library.get("owned_folders") or [] for video in folder.get("videos") or []]
    complete_cols = [c for c in library.get("subscribed_collections") or [] if c.get("listing") == "complete"]
    gamedev_follows = [p for p in library.get("follows") or [] if p.get("likely_gamedev_or_programming")]
    removed = library.get("removed_since_2026_11_27") or []
    folders = library.get("owned_folders") or []
    folder_labels = "、".join(f'<span>{esc(folder["name"])}</span>' for folder in folders if folder.get("name"))
    metrics = "".join(
        [
            metric_card("自有收藏视频", counts["owned_videos"], f"收藏夹 {counts['owned_folders']} 个，清单完整 19/19"),
            metric_card("订阅合集（清单）", counts["subscribed_collections"], f"此前已进实验室 {counts.get('already_in_lab', 0)}，本轮萃取 {counts.get('unity_demo_extract', 0)}，游戏/引擎档案 {counts.get('html_catalog', 0)}，非游戏 {counts.get('keep_non_game', 0)}"),
            metric_card("已列出分集", counts["subscribed_collection_videos_listed"], f"合集标称合计 {counts['subscribed_collection_videos_stated']}；已核官方课表已并入，超长杂集不逐条列出"),
            metric_card("关注的 UP", counts["follows"], f"关注列表 104/104，本轮未取关；UP 目录去重后 {counts['uploaders']} 人"),
        ]
    )

    bars = "".join(bar_row(name, count, cat_max) for name, count in cat_items)
    authors = "".join(
        author_item(
            person.get("name") or person.get("mid"),
            ("已关注 · " if person.get("followed") else "")
            + (f"收藏 {person.get('owned_favorite_videos')} · " if person.get("owned_favorite_videos") else "")
            + (f"合集 {person.get('subscribed_collections')}" if person.get("subscribed_collections") else "出现在目录中"),
            (person.get("subscribed_collections") or 0) + (person.get("owned_favorite_videos") or 0),
        )
        for person in top_ups
    )

    owned_shelf = "".join(
        shelf_item(
            video.get("title"),
            video.get("url"),
            (f"{video.get('uploader') or '未知 UP'} · {video.get('duration') or '时长未知'} · "
             f"收藏于 {video.get('fav_date') or '日期未显示年份'}"),
            [t for t in [video.get("folder_name"), video.get("category")] if t],
        )
        for video in owned_videos
    )
    collection_shelf = "".join(
        shelf_item(
            col.get("title"),
            col.get("official_url") or col.get("creator_space"),
            col.get("creator") or "未知 UP",
            [col.get("category") or ("技术" if col.get("is_tech") else "非技术")],
            status=f"完整 {col.get('listed_count')}/{col.get('stated_count')}",
        )
        for col in complete_cols
    )
    follow_shelf = "".join(
        shelf_item(
            person.get("name"),
            person.get("space_url"),
            person.get("sign") or "关注列表未显示签名",
            ["游戏开发/编程"],
        )
        for person in gamedev_follows
    )

    removed_html = "".join(
        (
            '<article class="removed-item">'
            f"<h4>{('<a href=\"' + esc(item.get('url')) + '\" target=\"_blank\" rel=\"noopener noreferrer\">' + esc(item.get('title')) + '</a>') if item.get('url') else esc(item.get('title'))}</h4>"
            "<p>"
            + (f"UP：<a href=\"{esc(item.get('uploader_space'))}\" target=\"_blank\" rel=\"noopener noreferrer\">{esc(item.get('uploader') or item.get('uploader_mid'))}</a>。"
               if item.get("uploader_space")
               else f"UP：{esc(item.get('uploader') or '未记录')}。")
            + f" BV：{esc(item.get('bvid') or '无')}。"
            + f"{esc(item.get('note') or '')}"
            + "</p></article>"
        )
        for item in removed
    )

    organized = [c for c in (library.get("subscribed_collections") or []) if c.get("organize_action") == "already_in_lab"]

    def organized_item_html(item: dict) -> str:
        href = item.get("official_url") or ""
        title = esc(item.get("title"))
        heading = (
            f'<a href="{esc(href)}" target="_blank" rel="noopener noreferrer">{title}</a>'
            if href
            else title
        )
        if item.get("creator_space"):
            up = (
                f'UP：<a href="{esc(item.get("creator_space"))}" target="_blank" '
                f'rel="noopener noreferrer">{esc(item.get("creator") or item.get("creator_mid"))}</a>。'
            )
        else:
            up = f"UP：{esc(item.get('creator') or '未记录')}。"
        if item.get("lab_name"):
            lab = f" 已进入 <strong>{esc(item.get('lab_name'))}</strong>"
            lab += "。"
        else:
            lab = " 已整理进 UnityLabs。"
        reason = f" {esc(item.get('organize_reason'))}" if item.get("organize_reason") else ""
        stated = esc(item.get("stated_count") if item.get("stated_count") is not None else "—")
        listed = esc(item.get("listed_count") or 0)
        category = esc(item.get("category") or "未分类")
        return (
            '<article class="removed-item organized-item">'
            f"<h4>{heading}</h4><p>"
            f"{up} 分类：{category}。标称 {stated} 集，已列出 {listed}。{lab}"
            f"状态：已进实验室 / 已取消订阅。{reason}</p></article>"
        )

    organized_html = "".join(organized_item_html(item) for item in organized)

    def _catalog_items(group: str | None = None, action: str | None = None, syllabus: bool | None = None):
        rows = []
        for col in library.get("subscribed_collections") or []:
            if action and col.get("organize_action") != action:
                continue
            if group and col.get("organize_group") != group:
                continue
            if syllabus is True and not col.get("needs_official_syllabus"):
                continue
            if col.get("organize_action") == "already_in_lab":
                continue
            rows.append(col)
        return rows

    remaining_catalog = [
        c for c in (library.get("subscribed_collections") or [])
        if c.get("organize_action") in ("html_catalog", "html_fundamentals", "html_news_or_talks")
    ]
    extract_cols = [c for c in (library.get("subscribed_collections") or []) if c.get("organize_action") in ("unity_demo_extract", "godot_demo_extract")]
    keep_cols = [c for c in (library.get("subscribed_collections") or []) if c.get("organize_action") == "keep_non_game"]
    incomplete_cols = [
        c for c in remaining_catalog
        if c.get("syllabus_incomplete") and c.get("organize_group") not in ("mega", "fundamentals", "talks", "keep_non_game")
        and c.get("syllabus_status") in ("none", "partial")
        and c.get("organize_group") in ("engine", "tools", "member")
    ]

    def catalog_item_html(col: dict) -> str:
        href = col.get("official_url") or col.get("creator_space") or ""
        title = esc(col.get("title"))
        heading = (
            f'<a href="{esc(href)}" target="_blank" rel="noopener noreferrer">{title}</a>'
            if href
            else title
        )
        if col.get("creator_space"):
            up = (
                f'UP：<a href="{esc(col.get("creator_space"))}" target="_blank" '
                f'rel="noopener noreferrer">{esc(col.get("creator") or col.get("creator_mid"))}</a>'
            )
        else:
            up = f"UP：{esc(col.get('creator') or '未记录')}"
        links = []
        if col.get("official_url"):
            links.append(
                f'<a href="{esc(col.get("official_url"))}" target="_blank" rel="noopener noreferrer">官方合集</a>'
            )
        stated = esc(col.get("stated_count") if col.get("stated_count") is not None else "—")
        listed = esc(col.get("listed_count") or 0)
        titles = esc(col.get("verified_title_count") if col.get("verified_title_count") is not None else listed)
        analysis = esc(col.get("content_analysis") or col.get("organize_reason") or "尚无内容分析。")
        intro = (
            f'<p class="official-intro"><strong>官方简介</strong> {esc(col.get("official_intro"))}</p>'
            if col.get("official_intro")
            else ""
        )
        note = f'<p class="syllabus-note">课表说明：{esc(col.get("syllabus_note"))}</p>' if col.get("syllabus_note") else ""
        demos = ""
        if col.get("demo_ids"):
            demos = f'<p class="lab-line">教学萃取：{esc("、".join(col.get("demo_ids") or []))}，在 {esc(col.get("lab_name") or "UnityLabs")}。</p>'
        tags = "".join(
            f'<span class="tag">{esc(t)}</span>'
            for t in [
                col.get("category"),
                col.get("organize_status_label"),
                "课表已核对" if col.get("syllabus_status") == "complete" else "",
                "课表不完整" if col.get("syllabus_incomplete") and col.get("syllabus_status") != "mega_not_enumerated" else "",
                "合集级目录" if col.get("syllabus_status") == "mega_not_enumerated" else "",
            ]
            if t
        )
        return (
            '<article class="shelf-book catalog-entry">'
            f"<div><h4>{heading}</h4>"
            f"<p>{up} · mid {esc(col.get('creator_mid') or '缺失')} · 分类：{esc(col.get('category') or '未分类')} · "
            f"标称 {stated} 集，已列出 {listed}（标题已核 {titles}）。"
            f" {' '.join(links)}</p>"
            f"{intro}<p class=\"content-analysis\">{analysis}</p>{note}{demos}"
            f'<div class="shelf-tags">{tags}</div></div></article>'
        )

    def catalog_shelf(items, empty="暂无"):
        if not items:
            return f"<p class=\"book-description\">{esc(empty)}</p>"
        return "".join(catalog_item_html(col) for col in items)

    fundamentals_shelf = catalog_shelf([
        c for c in (library.get("subscribed_collections") or [])
        if c.get("organize_group") == "fundamentals" or c.get("organize_action") == "html_fundamentals"
    ])
    talks_shelf = catalog_shelf([
        c for c in (library.get("subscribed_collections") or [])
        if c.get("organize_group") == "talks" or c.get("organize_action") == "html_news_or_talks"
    ])
    extract_shelf = catalog_shelf(extract_cols)
    incomplete_shelf = catalog_shelf(incomplete_cols)
    keep_shelf = catalog_shelf(keep_cols)
    mega_shelf = catalog_shelf([c for c in remaining_catalog if c.get("organize_group") == "mega"])
    engine_other_shelf = catalog_shelf([
        c for c in remaining_catalog
        if c.get("organize_group") in ("engine", "tools", "member") and c not in incomplete_cols
    ])

    gaps_html = "".join(f"<li>{esc(text)}</li>" for text in library.get("limitations", []))

    snapshot = (
        f"本页由 {inventoried} 的关注/收藏清单在 {generated}（Asia/Shanghai）生成。"
        f"自有收藏夹 {counts['owned_folders']} 个、视频 {counts['owned_videos']}/{counts['owned_videos']} 已完整收录；"
        f"清单中订阅合集 {counts['subscribed_collections']} 个：此前已进 UnityLabs {counts.get('already_in_lab', 0)} 个（已取消订阅，本页保留对照），"
        f"本轮新抽进实验室 {counts.get('unity_demo_extract', 0)} 个（仍保持订阅），"
        f"游戏/引擎 HTML 档案 {counts.get('html_catalog', 0)} 个，相关基础 {counts.get('fundamentals', 0)}，资讯/访谈 {counts.get('talks', 0)}，"
        f"非游戏保留 {counts.get('keep_non_game', 0)} 个。"
        f"已列出分集 {counts['subscribed_collection_videos_listed']} / 标称 {counts['subscribed_collection_videos_stated']}；"
        f"关注 {counts['follows']}/{counts['follows']}，UP 目录 {counts['uploaders']} 人。"
        "每条游戏/引擎合集都有内容分析，不只是一个链接。本页不会调用 B 站接口。本轮未取关，也没有对具名合集做新的取消订阅。"
    )

    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>我的 B 站收藏库</title>
    <style>
{css}
{extra_css}
    </style>
</head>
<body>
    <div class="page">
        <div class="shell">
            <section class="hero">
                <div class="hero-grid">
                    <div>
                        <span class="eyebrow">Personal Bilibili Archive</span>
                        <h1>我的 B 站收藏库</h1>
                        <p>把自有收藏夹、订阅合集和关注的 UP，整理成可以搜索、筛选和本地管理的离线档案。用法对齐「我的微信读书图书馆」：数据嵌在页面里，直接打开就能用。已整理进 UnityLabs 的合集单独对照；不适合做 Demo 的游戏/引擎课在这里按档案浏览。视频跳到播放页，UP 跳到空间页，关注和取消关注请在 B 站完成。</p>
                        <div class="hero-meta">
                            <span class="meta-pill">最近生成：{esc(generated)}（Asia/Shanghai）</span>
                            <span class="meta-pill">数据截止：{esc(inventoried)}</span>
                        </div>
                        <div class="hero-links">
                            <a href="../">返回知识库上一级</a>
                            <span>{folder_labels}</span>
                        </div>
                        <div class="snapshot-note" id="snapshotNote">
                            <strong>静态快照</strong>
                            <span>{esc(snapshot)}</span>
                        </div>
                        <div class="caution-note">
                            <strong>不会改 B 站账号。</strong>
                            这里的状态、标签、备注和自定义分组只保存在本浏览器的 localStorage（键名 <code>mjx1010.bilibiliFavorites.v1</code>），与微信读书页互不冲突。页面不能替你取消收藏或取关；需要时请打开对应视频、收藏夹或 UP 主页，在 B 站自行操作。
                        </div>
                    </div>
                    <aside class="hero-panel">
                        <div>
                            <h2>收藏库总览</h2>
                            <p>这一版沿用个人书房的视觉方向：先看规模和结构，再进入可筛选的全量浏览区。自有收藏和订阅合集分开陈列，避免混成一团。</p>
                        </div>
                        <div class="panel-number">{esc(counts['owned_videos'])}</div>
                        <small>自有收藏视频 <strong>{esc(counts['owned_videos'])}</strong> 条，另有订阅合集 <strong>{esc(counts['subscribed_collections'])}</strong> 个、关注 <strong>{esc(counts['follows'])}</strong> 人。</small>
                    </aside>
                </div>
            </section>

            <section class="section">
                <div class="section-head">
                    <div>
                        <div class="section-kicker">Dashboard</div>
                        <h2>收藏看板</h2>
                        <p>先看自有收藏是否完整，再看订阅合集还缺哪些分集，以及 UP 目录是否能跳到空间页。</p>
                    </div>
                </div>
                <div class="metrics">
                    {metrics}
                </div>
            </section>

            <section class="section">
                <div class="section-head">
                    <div>
                        <div class="section-kicker">Insights</div>
                        <h2>主题与 UP 分布</h2>
                        <p>左边是订阅合集的主题构成，右边是同时出现在收藏或合集里较多的 UP。</p>
                    </div>
                </div>
                <div class="insights-grid">
                    <div class="insight-panel">
                        <h3>订阅合集主题</h3>
                        <div class="bars">{bars}</div>
                    </div>
                    <div class="insight-panel">
                        <h3>收藏与合集中的 UP</h3>
                        <div class="author-list">{authors}</div>
                    </div>
                </div>
            </section>

            <section class="section">
                <div class="section-head">
                    <div>
                        <div class="section-kicker">Curated Shelves</div>
                        <h2>精选架</h2>
                        <p>自有收藏全部列出；这里的订阅合集架仍只放已完整收录课表的 16 部。其余游戏/引擎档案、已进实验室对照和基础课程在下方分区，也可在「全部收藏与 UP」里按整理状态筛选。</p>
                    </div>
                </div>
                <div class="shelves">
                    <section class="shelf">
                        <div class="shelf-head">
                            <div>
                                <h3>自有收藏夹</h3>
                                <p>当前账号下的默认收藏夹，共 {esc(counts['owned_videos'])} 条，点击标题看视频，卡片里可跳转 UP 主页。</p>
                            </div>
                            <div class="meta-pill">{esc(counts['owned_videos'])} 条</div>
                        </div>
                        <div class="shelf-grid">{owned_shelf}</div>
                    </section>
                    <section class="shelf">
                        <div class="shelf-head">
                            <div>
                                <h3>完整课表合集</h3>
                                <p>已逐条列出分集的订阅合集，不是全部 102 个订阅。</p>
                            </div>
                            <div class="meta-pill">{esc(counts['subscribed_collections_complete'])} 部</div>
                        </div>
                        <div class="shelf-grid">{collection_shelf}</div>
                    </section>
                    <section class="shelf">
                        <div class="shelf-head">
                            <div>
                                <h3>游戏开发 / 编程 UP</h3>
                                <p>来自关注列表的本地标记，不是 B 站官方认证。点名字打开空间页。</p>
                            </div>
                            <div class="meta-pill">{esc(counts['gamedev_follows'])} 人</div>
                        </div>
                        <div class="shelf-grid">{follow_shelf}</div>
                    </section>
                </div>
            </section>

            <section class="section library-browser" id="library-browser">
                <div class="section-head">
                    <div>
                        <div class="section-kicker">Browse</div>
                        <h2>全部收藏与 UP</h2>
                        <p>按自有收藏、订阅合集、关注列表和去重后的 UP 目录浏览。支持搜索、分类、本地状态和自定义分组。页面离线可用。</p>
                    </div>
                </div>
                <div class="browser-panel">
                    <div class="tab-bar" id="tabBar">
                        <button class="tab-btn is-active" type="button" data-tab="owned">自有收藏（{esc(counts['owned_videos'])}）</button>
                        <button class="tab-btn" type="button" data-tab="collections">订阅合集（{esc(counts['subscribed_collections'])}）</button>
                        <button class="tab-btn" type="button" data-tab="follows">关注的 UP（{esc(counts['follows'])}）</button>
                        <button class="tab-btn" type="button" data-tab="uploaders">UP 目录（{esc(counts['uploaders'])}）</button>
                    </div>
                    <div class="manage-bar">
                        <div>
                            <p id="manageStatus">正在读取本地管理数据…</p>
                            <div class="manage-actions">
                                <button class="sync-button" id="exportButton" type="button">导出本地管理</button>
                                <label class="sync-button sync-button-ghost" for="importInput">导入本地管理</label>
                                <input id="importInput" type="file" accept="application/json,.json" hidden>
                                <button class="sync-button sync-button-ghost" id="resetButton" type="button">清空本地管理</button>
                            </div>
                        </div>
                        <div class="list-editor">
                            <input id="newListInput" class="control" type="text" placeholder="新建自定义分组，例如：下周看、启蒙">
                            <button class="sync-button sync-button-ghost" id="createListButton" type="button">创建分组</button>
                        </div>
                    </div>
                    <div class="controls">
                        <input id="searchInput" class="control" type="search" placeholder="搜索标题、BV、UP 名、mid、分类或合集分集">
                        <select id="statusFilter" class="control">
                            <option value="all">全部本地状态</option>
                            <option value="">未标记</option>
                            <option value="later">待看</option>
                            <option value="watching">在看</option>
                            <option value="watched">已看</option>
                            <option value="archived">归档</option>
                        </select>
                        <select id="categoryFilter" class="control">
                            <option value="all">全部分类</option>
                        </select>
                        <select id="organizeFilter" class="control" hidden>
                            <option value="all">全部整理状态</option>
                            <option value="already_in_lab">已进实验室（已取消订阅）</option>
                            <option value="unity_demo_extract">本轮教学萃取（仍订阅）</option>
                            <option value="html_catalog">游戏/引擎档案</option>
                            <option value="fundamentals">相关基础</option>
                            <option value="talks">资讯/访谈</option>
                            <option value="needs_syllabus">课表不完整</option>
                            <option value="keep_non_game">非游戏保留</option>
                        </select>
                        <select id="sourceFilter" class="control" hidden>
                            <option value="all">全部来源</option>
                            <option value="follow">关注列表</option>
                            <option value="owned_favorite">来自自有收藏</option>
                            <option value="subscribed_collection">来自订阅合集</option>
                            <option value="not_followed">未出现在关注列表</option>
                        </select>
                        <select id="listFilter" class="control">
                            <option value="all">全部分组</option>
                        </select>
                        <select id="sortFilter" class="control">
                            <option value="default">默认排序</option>
                            <option value="title">标题 / 名称</option>
                            <option value="uploader">UP / 作者</option>
                            <option value="status">本地状态</option>
                            <option value="count">数量优先</option>
                        </select>
                    </div>
                    <div class="filter-pills" id="quickFilters"></div>
                    <div class="browser-meta">
                        <div id="resultSummary">正在载入收藏…</div>
                        <div>管理数据只存在本机浏览器；导出一份 JSON 即可备份到别的设备。</div>
                    </div>
                    <div class="books-grid" id="booksGrid"></div>
                    <div class="empty-state" id="emptyState" hidden>没有找到匹配条目。试试放宽关键词，或切换栏目和快速筛选。</div>
                    <div class="pagination" id="pagination" hidden>
                        <div class="pagination-info" id="paginationInfo">第 1 页</div>
                        <div class="pagination-controls" id="paginationControls"></div>
                    </div>
                </div>
            </section>

            <section class="section" id="organized-labs">
                <div class="section-head">
                    <div>
                        <div class="section-kicker">UnityLabs</div>
                        <h2>已整理进实验室的合集</h2>
                        <p>这 {esc(counts.get('already_in_lab', 0))} 个合集此前已整理进 UnityLabs，并已在 B 站取消订阅（不是本轮新取消的）。本页保留标题、UP、官方合集和实验室对照，方便回看。用 Unity 2022.3.60f1 打开对应子目录即可，不要打开 UnityLabs 根目录。</p>
                    </div>
                    <div class="meta-pill">{esc(counts.get('already_in_lab', 0))} 部</div>
                </div>
                <div class="removed-list">{organized_html}</div>
            </section>

            <section class="section" id="demo-extracts">
                <div class="section-head">
                    <div>
                        <div class="section-kicker">UnityLabs Extracts</div>
                        <h2>本轮抽进实验室的合集</h2>
                        <p>这些合集已抽进教学实验室，不是完整课程移植。Unity 演示在 UnityLabs 子工程（Unity 2022.3.60f1，不要打开仓库根目录）；Godot 演示在新建的 GodotLabs（Godot 4.1.2，不要写入既有 Godot 目录）。合集仍然保持订阅，本轮没有取消订阅。部分是已核课表萃取，部分是在缺少官方课表时按合集主题做的代表演示，卡片里会写明。可在上方「订阅合集」栏目展开内容分析和已核分集。</p>
                    </div>
                    <div class="meta-pill">{esc(counts.get('unity_demo_extract', 0) + counts.get('godot_demo_extract', 0))} 部</div>
                </div>
                <div class="shelf-grid catalog-grid">{extract_shelf}</div>
            </section>

            <section class="section" id="html-catalog">
                <div class="section-head">
                    <div>
                        <div class="section-kicker">HTML Archive</div>
                        <h2>游戏 / 引擎档案与相关基础</h2>
                        <p>不适合做成教学 Demo、或课表仍不完整的合集在这里归档。每条都有内容分析、UP 与官方/订阅链接，不再只放一个标题。超长杂集只做合集级说明，不会假装已经列出全部数百或上千集。完整分集列表（若有）在上方「订阅合集」栏目中展开。</p>
                    </div>
                    <div class="meta-pill">档案 {esc(counts.get('html_catalog', 0))}</div>
                </div>
                <div class="shelves">
                    <section class="shelf">
                        <div class="shelf-head">
                            <div>
                                <h3>课表仍不完整的引擎合集</h3>
                                <p>包括万人同屏、硬核游戏开发（官方页未捕获课表）以及 Shader 教程第 33–39 集标题未配对等。不编造分集，也不据此发明 Demo。</p>
                            </div>
                            <div class="meta-pill">{esc(len(incomplete_cols))} 部</div>
                        </div>
                        <div class="shelf-grid catalog-grid">{incomplete_shelf}</div>
                    </section>
                    <section class="shelf">
                        <div class="shelf-head">
                            <div>
                                <h3>其他游戏 / 引擎 / 工具合集</h3>
                                <p>已有完整分析、但不宜整课复刻的引擎课、工具分享和会员课。</p>
                            </div>
                            <div class="meta-pill">{esc(sum(1 for c in (library.get('subscribed_collections') or []) if c.get('organize_action')=='html_catalog' and c.get('organize_group') in ('engine','tools','member') and c not in incomplete_cols))} 部</div>
                        </div>
                        <div class="shelf-grid catalog-grid">{engine_other_shelf}</div>
                    </section>
                    <section class="shelf">
                        <div class="shelf-head">
                            <div>
                                <h3>超长合集与引擎杂集</h3>
                                <p>Godot / UE / CodeMonkey / GAMES Webinar / 就业答疑等，只做合集级档案。</p>
                            </div>
                            <div class="meta-pill">{esc(sum(1 for c in (library.get('subscribed_collections') or []) if c.get('organize_group') == 'mega'))} 部</div>
                        </div>
                        <div class="shelf-grid catalog-grid">{mega_shelf}</div>
                    </section>
                    <section class="shelf">
                        <div class="shelf-head">
                            <div>
                                <h3>相关基础</h3>
                                <p>C++、操作系统、大模型、Linux 内核、入门编程、CoreDumped、面试、Effective C#、AI 编程、有趣的 Github、数据结构等，不做成 Unity Demo。</p>
                            </div>
                            <div class="meta-pill">{esc(counts.get('fundamentals', 0))} 部</div>
                        </div>
                        <div class="shelf-grid catalog-grid">{fundamentals_shelf}</div>
                    </section>
                    <section class="shelf">
                        <div class="shelf-head">
                            <div>
                                <h3>资讯 / 访谈</h3>
                                <p>游戏行业访谈，属于游戏/引擎目录，但不是 Demo 素材。</p>
                            </div>
                            <div class="meta-pill">{esc(counts.get('talks', 0))} 部</div>
                        </div>
                        <div class="shelf-grid catalog-grid">{talks_shelf}</div>
                    </section>
                    <section class="shelf">
                        <div class="shelf-head">
                            <div>
                                <h3>非游戏保留</h3>
                                <p>育儿、动画、毛选、资讯和程序员随笔等，继续保留订阅，不作为游戏/引擎整理对象。</p>
                            </div>
                            <div class="meta-pill">{esc(counts.get('keep_non_game', 0))} 部</div>
                        </div>
                        <div class="shelf-grid catalog-grid">{keep_shelf}</div>
                    </section>
                </div>
            </section>

            <section class="section">
                <div class="section-head">
                    <div>
                        <div class="section-kicker">History</div>
                        <h2>已不在收藏夹的条目</h2>
                        <p>对照 2026-11-27 的 22 条清单，2026-12-01 时默认收藏夹少了下面 3 条。它们不是当前收藏，只作为归档对照；标题和 UP 信息来自旧清单，未重新编造。这与上方「已取消订阅的实验室合集」不是同一批。</p>
                    </div>
                </div>
                <div class="removed-list">{removed_html}</div>
            </section>

            <section class="section">
                <div class="section-head">
                    <div>
                        <div class="section-kicker">Coverage</div>
                        <h2>覆盖范围与缺口</h2>
                        <p>这份档案来自已有清单，没有用非官方接口做全量刷新。下面这些限制写在页面上，避免误以为 102 个合集都已逐集收录，或把已取消的失效条目编造出标题。侧栏现有 61 条具名合集；15 条「该合集已失效」已取消订阅且从未恢复原名。</p>
                    </div>
                </div>
                <ul class="gaps-list">{gaps_html}</ul>
            </section>

            <footer class="footer">
                <div>由 <strong>bilibili-favorites/build-library.py</strong> 从页面内已公开的数据重建。视觉样式复用微信读书图书馆页面。</div>
                <div>自有收藏 {esc(counts['owned_videos'])} · 订阅合集 {esc(counts['subscribed_collections'])}（此前已进实验室 {esc(counts.get('already_in_lab', 0))} · 本轮萃取 {esc(counts.get('unity_demo_extract', 0) + counts.get('godot_demo_extract', 0))} · 档案 {esc(counts.get('html_catalog', 0))} · 非游戏 {esc(counts.get('keep_non_game', 0))}） · 关注 {esc(counts['follows'])} · UP 目录 {esc(counts['uploaders'])}。生成于 {esc(generated)}（Asia/Shanghai）。本轮未取关，也没有新的取消订阅。</div>
            </footer>
        </div>
    </div>
    <script id="libraryData" type="application/json">{embed_json(library)}</script>
    <script>
{app_js}
    </script>
</body>
</html>
"""


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, default=HERE / "index.html", help="已审核的公开页面")
    parser.add_argument("--out", type=Path, default=HERE / "index.html")
    parser.add_argument(
        "--weread-html",
        type=Path,
        default=HERE.parent / "weread-analysis" / "index.html",
    )
    args = parser.parse_args()

    # 只重建公开页面。个人收藏清单还包含账户、收藏夹链接和本机目录，不能直接嵌入。
    source = args.source.read_text(encoding="utf-8")
    payloads = re.findall(r'<script id="libraryData" type="application/json">(.*?)</script>', source, re.S)
    if len(payloads) != 1:
        raise SystemExit("未找到唯一的公开收藏数据")
    library = json.loads(payloads[0])
    if (
        {"account", "sources", "gaps"} & library.keys()
        or any("url" in folder for folder in library["owned_folders"])
        or any({"lab_path", "lab_repo_url", "favlist_url"} & item.keys() for item in library["subscribed_collections"])
    ):
        raise SystemExit("输入包含未公开的账户或本地字段")
    css = extract_weread_css(args.weread_html)
    extra_css = (HERE / "extra.css").read_text(encoding="utf-8")
    app_js = (HERE / "app.js").read_text(encoding="utf-8")
    args.out.write_text(build(library, css, extra_css, app_js), encoding="utf-8", newline="\n")
    print(f"wrote {args.out} ({args.out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
