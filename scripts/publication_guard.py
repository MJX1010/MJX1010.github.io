#!/usr/bin/env python3
"""检查知识库的公开源、Git 变更和待部署页面。报告只含规则及位置。"""

from __future__ import annotations

import argparse
import hashlib
from html.parser import HTMLParser
import json
import re
from pathlib import Path, PurePosixPath
import subprocess

from privacy_preflight import TEXT_SUFFIX_BLOCKLIST, example_assignment, scan_text
from wiki_lint import lint_tag_case, load_notes, note_tags, parse_frontmatter, tag_case_conflicts

ROOT = Path(__file__).resolve().parent.parent
MEDIA_MANIFEST = "scripts/approved_public_media.json"
STATIC_COLLECTIONS = (
    "weread-analysis/index.html",
    "bilibili-favorites/index.html",
)
PRIVATE_DIRS = frozenset({"private", "secrets", "_workspace_notes", ".obsidian", ".omc", "生活随记"})
SENSITIVE_SUFFIXES = frozenset({".pem", ".key", ".p12", ".pfx", ".kdbx", ".sqlite", ".db"})
PUBLISHED_TEXT = frozenset({".html", ".htm", ".json", ".xml", ".txt", ".md", ".js", ".css", ".svg"})


def git(*args: str) -> bytes:
    return subprocess.run(
        ["git", *args], cwd=ROOT, check=True, capture_output=True
    ).stdout


def read_name_list(data: bytes) -> list[str]:
    return [item.decode("utf-8") for item in data.split(b"\x00") if item]


def forbidden_path(path: str) -> bool:
    parts = PurePosixPath(path).parts
    name = parts[-1].lower()
    if any(part.lower() in PRIVATE_DIRS for part in parts):
        return True
    if name == ".env.example":
        return False
    return name == ".env" or name.startswith(".env.") or PurePosixPath(path).suffix.lower() in SENSITIVE_SUFFIXES


def issue(path: str, rule: str, line: int = 0) -> dict[str, object]:
    return {"path": path, "rule": rule, "line": line}


class PageContent(HTMLParser):
    def __init__(self):
        super().__init__()
        self.body: list[str] = []
        self.records: list[str] = []
        self.script: str | None = None

    def handle_starttag(self, tag, attrs):
        if tag in {"li", "p", "div", "pre", "tr", "br"}:
            self.body.append("\n")
        if tag in {"script", "style"}:
            self.script = dict(attrs).get("type", "") if tag == "script" else ""

    def handle_endtag(self, tag):
        if tag in {"script", "style"}:
            self.script = None
        if tag in {"li", "p", "div", "pre", "tr"}:
            self.body.append("\n")

    def handle_data(self, data):
        if self.script is None:
            self.body.append(data)
        elif self.script == "application/json":
            self.records.append(data)


CREDENTIAL_KEYS = frozenset({
    "account", "username", "password", "passwd", "pwd", "apikey", "clientsecret", "accesstoken",
    "cookie", "authorization", "账号", "账户", "用户名", "密码", "口令", "手机号", "身份证号",
})


def json_has_private_value(value) -> bool:
    if isinstance(value, dict):
        return any(
            (re.sub(r"[-_ ]", "", key.lower()) in CREDENTIAL_KEYS
             and item is not None
             and (not isinstance(item, str) or not example_assignment(item)))
            or json_has_private_value(item)
            for key, item in value.items()
        )
    if isinstance(value, list):
        return any(json_has_private_value(item) for item in value)
    return False


def check_bytes(path: str, data: bytes, approved: dict[str, str], *, artifact: bool = False) -> list[dict[str, object]]:
    if forbidden_path(path):
        return [issue(path, "private_path")]
    suffix = PurePosixPath(path).suffix.lower()
    if suffix in TEXT_SUFFIX_BLOCKLIST or b"\0" in data:
        if not artifact and approved.get(path) != hashlib.sha256(data).hexdigest():
            return [issue(path, "unreviewed_binary")]
        return []

    try:
        text = data.decode("utf-8-sig")
    except UnicodeError:
        return [issue(path, "unreadable_text")]
    findings: list[dict[str, object]] = []
    if path.startswith("content/") and suffix == ".md" and not path.startswith("content/_meta/"):
        meta, _, delimiter = parse_frontmatter(text)
        if not delimiter or meta.get("visibility") != "public" or str(meta.get("draft", "")).lower() == "true":
            findings.append(issue(path, "note_requires_public_visibility"))
    strict = artifact or path.startswith(("content/", "collections/")) or path in STATIC_COLLECTIONS
    findings.extend(
        item for item in scan_text(path, text, publication=strict)
        if not (artifact and path in {"postscript.js", "prescript.js"} and item["rule"] == "email")
    )
    if strict and suffix in {".html", ".htm", ".json"}:
        payloads = [text]
        if suffix in {".html", ".htm"}:
            page = PageContent()
            page.feed(text)
            payloads = page.records
            if any(
                item["rule"] == "credential_assignment"
                for item in scan_text(path, "".join(page.body), publication=True)
            ):
                findings.append(issue(path, "presented_credential"))
        records = [json.loads(payload) for payload in payloads]
        if any(json_has_private_value(record) for record in records):
            findings.append(issue(path, "structured_private_value"))
        # Quartz 在生成索引前还会解析正文标签并规范化路径。
        if artifact and path == "static/contentIndex.json":
            entries = ((Path(slug), note_tags(row)) for slug, row in records[0].items())
            if tag_case_conflicts(entries):
                findings.append(issue(path, "tag_case_collision"))
    return findings


def git_entries(tree: str, paths: list[str]) -> list[dict[str, object]]:
    data = git("ls-files", "--stage", "-z") if tree == ":" else git("ls-tree", "-r", "-z", tree)
    entries = {}
    for entry in read_name_list(data):
        header, _, path = entry.partition("\t")
        mode, *rest = header.split()
        if tree == ":":
            if rest[-1] != "0":
                if path in paths:
                    return [issue(path, "unmerged_index")]
                continue
            oid = rest[0]
        else:
            oid = rest[-1]
        entries[path] = (mode, oid)
    approved = json.loads(git("cat-file", "blob", entries[MEDIA_MANIFEST][1]))
    findings = []
    for path in sorted(set(paths)):
        if path not in entries:
            findings.append(issue(path, "missing_git_blob"))
            continue
        mode, oid = entries[path]
        if mode not in {"100644", "100755"}:
            findings.append(issue(path, "unreviewed_link"))
            continue
        findings.extend(check_bytes(path, git("cat-file", "blob", oid), approved))
    return findings


def stage_findings() -> list[dict[str, object]]:
    paths = read_name_list(git("diff", "--cached", "--name-only", "-z", "--diff-filter=ACMRT"))
    return git_entries(":", paths)


def range_findings(revision_range: str) -> list[dict[str, object]]:
    commits = read_name_list(git("rev-list", "--reverse", revision_range).replace(b"\n", b"\0"))
    for commit in commits:
        paths = read_name_list(git(
            "diff-tree", "--root", "-m", "-r", "--no-commit-id", "--name-only", "-z", "--diff-filter=ACMRT", commit
        ))
        findings = git_entries(commit, paths)
        if findings:
            return findings
    return []


def filesystem_findings(base: Path, *, artifact: bool) -> list[dict[str, object]]:
    approved = json.loads((ROOT / MEDIA_MANIFEST).read_text(encoding="utf-8"))
    if artifact:
        if not (base / "index.html").is_file():
            return [issue("index.html", "missing_publish_output")]
        targets = sorted(path for path in base.rglob("*") if path.is_file())
    else:
        targets = sorted(
            path for directory in ("content", "collections")
            for path in (ROOT / directory).rglob("*") if path.is_file()
        )
        targets.extend(ROOT / path for path in STATIC_COLLECTIONS)
    findings = []
    for target in targets:
        relative = target.relative_to(base).as_posix()
        if target.is_symlink() or not target.resolve().is_relative_to(base.resolve()):
            findings.append(issue(relative, "unreviewed_link"))
            continue
        if artifact and target.suffix.lower() not in PUBLISHED_TEXT:
            if forbidden_path(relative):
                findings.append(issue(relative, "private_path"))
            continue
        findings.extend(check_bytes(relative, target.read_bytes(), approved, artifact=artifact))
    if not artifact and not findings:
        for conflict in lint_tag_case(load_notes(base / "content")):
            findings.append(issue(conflict.path.relative_to(base).as_posix(), "tag_case_collision"))
    return findings


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--staged", action="store_true", help="检查实际暂存区")
    mode.add_argument("--range", metavar="FROM..TO", help="检查所有待推送提交的变更")
    mode.add_argument("--sources", action="store_true", help="检查当前知识库公开源")
    mode.add_argument("--artifact", type=Path, metavar="DIR", help="检查最终网站")
    args = parser.parse_args()

    try:
        if args.staged:
            findings = stage_findings()
        elif args.range:
            findings = range_findings(args.range)
        elif args.sources:
            findings = filesystem_findings(ROOT, artifact=False)
        else:
            findings = filesystem_findings(args.artifact.resolve(), artifact=True)
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError):
        print(json.dumps({"ok": False, "reason": "publication_check_failed"}))
        return 2
    print(json.dumps({"ok": not findings, "finding_count": len(findings), "findings": findings[:100]}, ensure_ascii=False))
    return 3 if findings else 0


if __name__ == "__main__":
    raise SystemExit(main())
