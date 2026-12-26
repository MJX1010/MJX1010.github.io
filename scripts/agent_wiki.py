"""Obsidian 本地 Wiki。直接读取 Markdown，无需模型服务或网络。"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import re
import sys

from wiki_lint import WIKILINK_RE, load_notes, parse_frontmatter


ROOT = Path(__file__).resolve().parents[1]
VAULT = ROOT / "content"
WIKI = VAULT / "private" / "Agent Wiki"
RAW = ROOT / "private" / "agent-wiki"
INDEX = WIKI / "专题索引.md"
LOG = WIKI / "维护日志.md"
TZ = timezone(timedelta(hours=-8))
BLOCK = re.compile(r" \^(src-[a-f0-9]{12})$")
SNAPSHOT = re.compile(r"^- 本地原文 [`]private/agent-wiki/原文/([a-f0-9]{64})\.txt[`]", re.M)
# 搜索摘要会被引用。避免回显原始地址中的请求参数。
URL = re.compile(r"(?:https?|file|chrome(?:-extension)?)://[^\s>）)]+", re.I)
BAD_NAME = re.compile(r'[\x00-\x1f\\/:*?"<>|#\[\]^]')


def read_json(name: str):
    return json.loads((RAW / name).read_text(encoding="utf-8"))


def ref_id(url: str) -> str:
    return "src-" + hashlib.sha256(url.encode()).hexdigest()[:12]


def private_path(path: Path) -> Path:
    # 拒绝重定向到公开笔记的链接和目录联接。
    if path.resolve() != path.absolute() or not path.is_relative_to(VAULT / "private"):
        raise ValueError("目标超出私有工作区或经过符号链接")
    return path


def relative(path: Path) -> str:
    return path.relative_to(VAULT).as_posix()


def wiki_link(path: Path, label: str, block: str = "") -> str:
    target = relative(path).removesuffix(".md")
    if block:
        target += "#^" + block
    return f"[[{target}|{label}]]"


def header(title: str, count: int, kind: str) -> str:
    return (
        f"---\ntitle: {json.dumps(title, ensure_ascii=False)}\n"
        f"tags:\n  - AgentWiki\n  - {kind}\nstatus: reviewed\nconfidence: 0.8\n"
        f"visibility: private\nlast_curated: {datetime.now(TZ).date()}\nsource_count: {count}\n---\n\n"
    )


def public_notes():
    return [n for n in load_notes(VAULT) if n.frontmatter.get("visibility") == "public"
            and str(n.frontmatter.get("draft", "")).lower() != "true"
            and n.path.resolve() == n.path.absolute()]


def local_notes():
    for path in sorted(WIKI.rglob("*.md")):
        if "模板" not in path.parts:
            yield private_path(path)


def index_body(notes) -> str:
    sections = defaultdict(list)
    for path in local_notes():
        if "专题" in path.parts:
            sections["本地专题"].append(wiki_link(path, path.stem))
    for n in notes:
        folder = n.rel_path.split("/")[0] if "/" in n.rel_path else "公开主页"
        sections[folder].append(wiki_link(n.path, n.title))
    lines = ["[[private/Agent Wiki/Wiki 首页|返回首页]] · [[private/Agent Wiki/收藏地图|查原始收藏]]",
             "", f"共 {len(notes)} 篇公开笔记和 {len(sections['本地专题'])} 篇本地专题。"
             "本页按笔记路径生成，修改正文后可重新生成目录。"]
    for title, items in sections.items():
        lines.extend(["", "## " + title, ""])
        lines.extend("- " + item for item in items)
    return "\n".join(lines) + "\n"


def rebuild() -> None:
    notes = public_notes()
    body = index_body(notes)
    path = private_path(INDEX)
    if path.exists():
        old = path.read_text(encoding="utf-8")
        if parse_frontmatter(old)[1] == body:
            return
        if "本页按笔记路径生成" not in old:
            raise ValueError("索引已被手动替换，保留原文件")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(header("专题索引", len(notes), "索引") + body, encoding="utf-8")


def search(query: str, scope: str, limit: int) -> list[dict]:
    words = list(dict.fromkeys(query.casefold().split()))
    if not words or limit < 1:
        raise ValueError("请输入关键词并指定正数上限")
    hits = []

    def body_lines(text):
        # 保留原文行号，便于从命中片段回查上下文。
        _, body, _ = parse_frontmatter(text)
        return enumerate(body.splitlines(), len(text.splitlines()) - len(body.splitlines()) + 1)

    def match(path, title, lines, kind):
        best = None
        for number, line in lines:
            excerpt = URL.sub("…", line).strip()
            if not excerpt or excerpt.startswith(("<", "---")):
                continue
            text = excerpt.casefold()
            label = title.casefold()
            if not all(w in text or w in label for w in words):
                continue
            score = sum((4 if w in label else 0) + (3 if w in text else 0) for w in words)
            if kind != "收藏":
                score += 2
                if len(excerpt) > 24 and "[[" not in excerpt and not excerpt.startswith(("#", "|")):
                    score += 2
            if best is None or score > best["score"]:
                best = dict(score=score, kind=kind, path=relative(path), line=number,
                            title=title, excerpt=excerpt[:220])
        if best:
            hits.append(best)

    if scope != "links":
        for note in public_notes():
            match(note.path, note.title, body_lines(note.text), "公开笔记")
    if scope in {"all", "notes"}:
        for path in local_notes():
            if any(section in path.parts for section in ("专题", "日记", "随记")):
                match(path, path.stem, body_lines(path.read_text(encoding="utf-8")), "本地笔记")
    if scope in {"all", "links"}:
        for path in sorted((WIKI / "收藏").glob("*.md")):
            for i, line in enumerate(private_path(path).read_text(encoding="utf-8").splitlines(), 1):
                if BLOCK.search(line):
                    match(path, path.stem, [(i, line)], "收藏")
    return sorted(hits, key=lambda h: -h["score"])[:limit]


def resolve_evidence(ref: str, catalog: dict, paths: dict) -> str:
    if ref in catalog:
        row = catalog[ref]
        path = WIKI / "收藏" / (row["topic"] + ".md")
        if relative(path) not in paths or f" ^{ref}\n" not in path.read_text(encoding="utf-8"):
            raise ValueError("缺少对应的收藏原文入口")
        return wiki_link(path, row["topic"] + " · " + ref, ref)
    path = paths.get(ref.removesuffix(".md") + ".md")
    if path is None:
        raise ValueError("出处必须是已收录的来源编号或相对笔记路径")
    return wiki_link(path, path.stem)


def snapshot_path(digest: str) -> Path:
    dest = RAW / "原文" / (digest + ".txt")
    if dest.resolve() != dest.absolute():
        raise ValueError("原文目录不可重定向")
    return dest


def archive_source(source: Path) -> str:
    # 原文不进 Obsidian 的渲染目录，避免引用素材中的远程嵌入被自动请求。
    if source.suffix.casefold() not in {".md", ".txt"} or not source.is_file():
        raise ValueError("原件必须是已有的 Markdown 或文本文件")
    data = source.read_bytes()
    if not data.decode("utf-8-sig").strip() or b"\x00" in data:
        raise ValueError("原件必须是非空 UTF-8 文本")
    dest = snapshot_path(hashlib.sha256(data).hexdigest())
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not dest.exists():
        with dest.open("xb") as stream:
            stream.write(data)
    if dest.read_bytes() != data:
        raise ValueError("原文存档校验失败，已保留原有文件")
    return "本地原文 `" + dest.relative_to(ROOT).as_posix() + "`"


def record(title: str, claim: str, boundary: str, refs: list[str], source: Path | None = None) -> Path:
    title = title.strip()
    if not title or BAD_NAME.search(title) or title.endswith(".") or len(title) > 100:
        raise ValueError("请使用可作为文件名的简短题目")
    if not claim.strip() or not boundary.strip() or not (refs or source):
        raise ValueError("需要结论、适用边界和出处")
    if any("\n" in text or "\r" in text or "[[" in text or URL.search(text)
           for text in (claim, boundary)):
        raise ValueError("结论与边界只写单行文字，出处通过 --ref 提供")
    paths = {relative(p): p for p in local_notes()}
    paths.update({n.rel_path: n.path for n in public_notes()})
    if any(p.stem.casefold() == title.casefold() for p in paths.values()):
        raise ValueError("已有同名笔记，请核对并合并正文")
    catalog = read_json("catalog.json") if any(r.startswith("src-") for r in refs) else {}
    evidence = [resolve_evidence(r, catalog, paths) for r in dict.fromkeys(refs)]
    path = private_path(WIKI / "专题" / (title + ".md"))
    private_path(LOG)
    private_path(INDEX)
    if not LOG.is_file() or not (WIKI / "Wiki 首页.md").is_file():
        raise ValueError("缺少本地 Wiki 首页或维护日志，请先恢复本地工作区")
    if INDEX.exists() and "本页按笔记路径生成" not in INDEX.read_text(encoding="utf-8"):
        raise ValueError("请先核对手工修改的索引")
    if source is not None:
        evidence.append(archive_source(source))
    body = f"## 结论\n\n{claim.strip()}\n\n## 适用边界\n\n{boundary.strip()}\n\n## 依据\n\n"
    body += "".join("- " + item + "\n" for item in evidence)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("x", encoding="utf-8") as stream:
        stream.write(header(title, len(evidence), "专题") + body + "\n[[private/Agent Wiki/Wiki 首页|返回首页]]\n")
    with LOG.open("a", encoding="utf-8") as stream:
        stamp = datetime.now(TZ).isoformat(timespec="minutes")
        stream.write(f"\n- {stamp} 新增 {wiki_link(path, title)}，引用 {len(evidence)} 项依据。\n")
    rebuild()
    return path


def check() -> dict:
    notes = public_notes()
    files = {n.rel_path.removesuffix(".md"): n.text for n in notes}
    errors = []
    seen = Counter()
    positions = {}
    paths = list(local_notes())
    for path in paths:
        key = relative(path).removesuffix(".md")
        text = path.read_text(encoding="utf-8")
        meta, _, _ = parse_frontmatter(text)
        if meta.get("visibility") != "private":
            errors.append("私有标记缺失 " + key)
        files[key] = text
        for line in text.splitlines():
            if m := BLOCK.search(line):
                seen[m[1]] += 1
                positions[m[1]] = (key, line)
    for path in paths:
        key = relative(path).removesuffix(".md")
        for digest in SNAPSHOT.findall(files[key]):
            stored = snapshot_path(digest)
            if not stored.is_file() or hashlib.sha256(stored.read_bytes()).hexdigest() != digest:
                errors.append("原文丢失或内容不一致 " + key)
        for dest in WIKILINK_RE.findall(files[key]):
            target = dest.split("|")[0].rstrip("\\")
            page, _, anchor = target.partition("#")
            if page and page not in files:
                errors.append("目标缺失 " + key + " → " + page)
            elif anchor.startswith("^") and " " + anchor + "\n" not in files[page or key]:
                errors.append("引用块缺失 " + anchor)
    if not INDEX.exists() or parse_frontmatter(INDEX.read_text(encoding="utf-8"))[1] != index_body(notes):
        errors.append("索引需要刷新")
    if seen or (RAW / "catalog.json").exists() or (RAW / "sources.json").exists():
        catalog = read_json("catalog.json")
        refs = defaultdict(list)
        for row in read_json("sources.json"):
            if not row["work"]:
                refs[ref_id(row["url"])].append(row["source"] + "-" + row["ref"])
        if set(seen) != set(catalog) or set(seen) != set(refs) or any(v != 1 for v in seen.values()):
            errors.append("来源编号有缺失或重复")
        for rid, rec in catalog.items():
            page, line = positions.get(rid, ("", ""))
            if rec["refs"] != refs.get(rid) or page != "private/Agent Wiki/收藏/" + rec["topic"]:
                errors.append("来源未与原分组对应 " + rid)
            dest = rec["link"]
            if dest.startswith(("https://", "http://")) and "(<" + dest + ">)" not in line:
                errors.append("收藏地址与目录不一致 " + rid)
    return dict(public=len(notes), local=len(paths), sources=len(seen), errors=errors)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    q = sub.add_parser("search", help="空格分开多个关键词")
    q.add_argument("query")
    q.add_argument("--scope", choices=["all", "public", "notes", "links"], default="all")
    q.add_argument("--limit", type=int, default=8)
    src = sub.add_parser("source", help="按来源编号查看原分组，不打印原始请求参数")
    src.add_argument("id")
    add = sub.add_parser("record", help="保存已核对的结论到本地专题")
    for arg in ("title", "claim", "boundary"):
        add.add_argument("--" + arg, required=True)
    add.add_argument("--ref", action="append", default=[], help="可重复，指定库内笔记或来源编号")
    add.add_argument("--from-file", type=Path, help="归档已读的 UTF-8 原件并引用，支持 .md 或 .txt")
    sub.add_parser("index", help="刷新本地专题目录")
    sub.add_parser("check", help="检查私有标记、来源与双链")
    args = parser.parse_args()
    try:
        if args.action == "search":
            result = search(args.query, args.scope, args.limit)
        elif args.action == "source":
            entry = read_json("catalog.json").get(args.id)
            if not entry:
                raise ValueError("未找到该来源编号")
            rows = {r["source"] + "-" + r["ref"]: r for r in read_json("sources.json")}
            result = dict(topic=entry["topic"], title=URL.sub("…", entry["title"]),
                          locations=[dict(ref=k, group=rows[k]["group"],
                                          date=datetime.fromtimestamp(rows[k]["date"], TZ).date().isoformat())
                                     for k in entry["refs"]])
        elif args.action == "record":
            result = dict(created=relative(record(args.title, args.claim, args.boundary, args.ref, args.from_file)))
        elif args.action == "index":
            rebuild()
            result = dict(updated=relative(INDEX))
        else:
            result = check()
    except (OSError, ValueError, KeyError, TypeError) as e:
        print(f"工作区操作失败，{e}", file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return int(isinstance(result, dict) and bool(result.get("errors")))


if __name__ == "__main__":
    raise SystemExit(main())
