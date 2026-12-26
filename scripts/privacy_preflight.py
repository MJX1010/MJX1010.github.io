#!/usr/bin/env python3
"""Scan files for secrets and personal information before they are uploaded."""

from __future__ import annotations

import argparse
from datetime import date
from html import unescape
import json
import re
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


ROOT = Path(__file__).resolve().parent.parent
TEXT_SUFFIX_BLOCKLIST = {
    ".7z",
    ".a",
    ".bin",
    ".class",
    ".dll",
    ".dylib",
    ".exe",
    ".gif",
    ".ico",
    ".jar",
    ".jpeg",
    ".jpg",
    ".lib",
    ".lockb",
    ".mp3",
    ".mp4",
    ".otf",
    ".pdf",
    ".png",
    ".so",
    ".ttf",
    ".wav",
    ".webm",
    ".woff",
    ".woff2",
    ".zip",
}
DEFAULT_EXCLUDES = ["_temp", "g", "weread-analysis", ".git", "node_modules", ".quartz-cache"]
PLACEHOLDER_HINTS = ("example", "sample", "dummy", "placeholder", "fake", "test", "changeme")


@dataclass(frozen=True)
class Rule:
    name: str
    pattern: re.Pattern[str]
    severity: str


CREDENTIAL_ASSIGNMENT = re.compile(
    r"""(?im)^[ \t]*(?:[-*][ \t]+)?(?:export[ \t]+)?["'\x60]?"""
    r"""(?:账号|账户|用户名|登录名|密码|口令|验证码|身份证号|手机号|"""
    r"""account|username|password|passwd|pwd|api[_-]key|client[_-]secret|access[_-]token|cookie|authorization)"""
    r"""["'\x60]?[ \t]*[:：=][ \t]*([^\r\n]+)"""
)
LOCAL_PATH = re.compile(r"(?i)\b[A-Z]:[/\\]+(?:Users|Projects|Notes)[/\\]")

# ] 和单引号可出现在查询值里。只在 Markdown 的相邻链接边界 )[
# 前停止，以免把后一个链接当作前一个链接的查询值。
WEB_LINK = re.compile(r"""(?i)(?:https?:)?//[\w.-]+(?::\d+)?[/?](?:(?!\)\[)[^\s<>"])*""")
CREDENTIAL_QUERY = {"access_token", "refresh_token", "client_secret", "api_key"}
BILI_TRACKING = {
    "buvid", "buvid3", "buvid4", "mid", "up_id", "vd_source", "unique_k",
    "from_spmid", "spm", "spmid", "spm_id_from", "is_story_h5", "plat_id", "timestamp",
}


def decode_url_entities(url: str) -> str:
    # 仅解码完整实体，避免把 &timestamp 的开头误读成 &times。
    return re.sub(r"&(?:amp|#\d+|#x[0-9a-f]+);", lambda m: unescape(m.group()), url, flags=re.I)


def clean_share_url(url: str) -> str:
    """清理完整地址。仅在 B 站识别 mid 等分享字段，保留分集和播放位置。"""
    if "?" not in url:
        return url
    parts = urlsplit(decode_url_entities(url))
    host = (parts.hostname or "").rstrip(".")
    bili = host in {"bilibili.com", "b23.tv"} or host.endswith((".bilibili.com", ".b23.tv"))
    pairs = parse_qsl(parts.query, keep_blank_values=True)
    keep = []
    for key, value in pairs:
        field = key.lower()
        if field in CREDENTIAL_QUERY:
            continue
        if bili and (field in BILI_TRACKING or field.startswith(("share_", "utm_"))):
            continue
        keep.append((key, value))
    if len(keep) == len(pairs):
        return url
    return urlunsplit(parts._replace(query=urlencode(keep)))


def clean_share_links(text: str) -> str:
    """正文中的成对括号属于 URL；多出的右括号可能是 Markdown 结束符。"""
    def clean(match: re.Match[str]) -> str:
        url = match.group()
        extra = max(0, url.count(")") - url.count("("))
        suffix = ")" * min(extra, len(url) - len(url.rstrip(")")))
        return clean_share_url(url.removesuffix(suffix)) + suffix

    return WEB_LINK.sub(clean, text)


RULES = [
    Rule("email", re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.IGNORECASE), "high"),
    Rule("cn_mobile", re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)"), "high"),
    Rule("cn_id_card", re.compile(r"(?<!\d)\d{17}[\dXx](?!\d)"), "high"),
    Rule("private_key", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"), "critical"),
    Rule("github_pat", re.compile(r"github_pat_[A-Za-z0-9_]{20,}"), "critical"),
    Rule("github_token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b"), "critical"),
    Rule("anthropic_key", re.compile(r"sk-ant-[A-Za-z0-9\-_]{20,}"), "critical"),
    Rule("openai_project_key", re.compile(r"sk-proj-[A-Za-z0-9\-_]{20,}"), "critical"),
    Rule("generic_sk_key", re.compile(r"\bsk-[A-Za-z0-9\-_]{24,}\b"), "critical"),
    Rule("aws_access_key", re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "critical"),
    Rule("google_api_key", re.compile(r"\bAIza[0-9A-Za-z\-_]{35}\b"), "critical"),
    Rule("slack_token", re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"), "critical"),
]


def normalize(items: list[str]) -> list[str]:
    return [item.strip().replace("\\", "/").rstrip("/") for item in items if item.strip()]


def should_scan(path: Path, excludes: list[str]) -> bool:
    path_str = path.as_posix()
    if any(part in {".git", "node_modules", ".quartz-cache"} for part in path.parts):
        return False
    if any(path_str == prefix or path_str.startswith(f"{prefix}/") for prefix in excludes):
        return False
    return path.suffix.lower() not in TEXT_SUFFIX_BLOCKLIST


def iter_targets(paths: list[str], excludes: list[str]) -> list[Path]:
    if not paths:
        paths = ["."]
    results: list[Path] = []
    for raw in paths:
        candidate = (ROOT / raw).resolve() if not Path(raw).is_absolute() else Path(raw)
        if not candidate.exists():
            continue
        if candidate.is_file():
            rel = candidate.resolve().relative_to(ROOT).as_posix()
            if should_scan(Path(rel), excludes):
                results.append(candidate)
            continue
        for file_path in candidate.rglob("*"):
            if not file_path.is_file():
                continue
            rel = file_path.resolve().relative_to(ROOT).as_posix()
            if should_scan(Path(rel), excludes):
                results.append(file_path)
    seen: set[Path] = set()
    ordered: list[Path] = []
    for item in results:
        if item not in seen:
            seen.add(item)
            ordered.append(item)
    return ordered


def is_placeholder(match_text: str) -> bool:
    lowered = match_text.lower()
    if any(hint in lowered for hint in PLACEHOLDER_HINTS):
        return True
    if lowered.endswith("@example.com") or lowered.endswith("@example.org"):
        return True
    return False


def is_benign_false_positive(rule_name: str, match_text: str, line: str) -> bool:
    if rule_name == "cn_mobile":
        return any(
            match_text in url.group()
            for url in re.finditer(
                r"""https?://(?:blog\.csdn\.net|csdn\.net|github\.com|stackoverflow\.com)/[^\s<>"']+""",
                line, re.IGNORECASE
            )
        )
    if rule_name != "cn_id_card":
        return False
    try:
        birth = match_text[6:14]
        date(int(birth[:4]), int(birth[4:6]), int(birth[6:]))
    except ValueError:
        return True
    weights = (7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2)
    checksum = sum(int(number) * weight for number, weight in zip(match_text[:-1], weights, strict=True))
    return match_text[-1].upper() != "10X98765432"[checksum % 11]


def example_assignment(raw: str) -> bool:
    value = raw.strip().strip("\x60\"' .,")
    if value in {"", "-", "—", "无", "已脱敏", "已省略", "null", "None", "{}", "[]"}:
        return True
    return re.fullmatch(
        r"[*•xX]{3,}|example(?:[-_][a-z]+)*|<[^<>\r\n]+>|\{\{[^{}]+\}\}|\$\{\{ secrets\.[A-Z0-9_]+ \}\}|\$\{[A-Z0-9_]+\}",
        value,
    ) is not None


def scan_text(path: str, text: str, *, publication: bool = False) -> list[dict[str, object]]:
    findings: list[dict[str, object]] = []
    if publication:
        for rule, pattern in (("credential_assignment", CREDENTIAL_ASSIGNMENT), ("local_path", LOCAL_PATH)):
            for match in pattern.finditer(text):
                if rule == "credential_assignment" and example_assignment(match[1]):
                    continue
                findings.append({
                    "path": path, "line": text.count("\n", 0, match.start()) + 1,
                    "rule": rule, "severity": "high",
                })

    for line_number, line in enumerate(text.splitlines(), start=1):
        if publication and ("?" in line or r"\u003" in line):
            # JSON 中的转义与 HTML 实体都应覆盖，报告中只记录位置。
            decoded = re.sub(r"\\u00([0-9A-Fa-f]{2})", lambda m: chr(int(m[1], 16)), line.replace(r"\/", "/"))
            if clean_share_links(decoded) != decoded:
                findings.append({"path": path, "line": line_number, "rule": "share_tracking", "severity": "high"})
        for rule in RULES:
            for match in rule.pattern.finditer(line):
                value = match.group(0)
                placeholder = (not publication and is_placeholder(value)) or (
                    rule.name == "email" and value.lower().endswith(("@example.com", "@example.org"))
                )
                if placeholder or is_benign_false_positive(rule.name, value, line):
                    continue
                findings.append({
                    "path": path, "line": line_number, "rule": rule.name, "severity": rule.severity,
                })
    return findings


def is_simple_webp(data: bytes) -> bool:
    """只识别单个 VP8 图像块，不放过扩展元数据、拼接内容或截断文件。"""
    if len(data) < 30 or data[:4] != b"RIFF" or data[8:16] != b"WEBPVP8 ":
        return False
    riff_size = int.from_bytes(data[4:8], "little")
    payload_size = int.from_bytes(data[16:20], "little")
    return (
        data[23:26] == b"\x9d\x01\x2a"
        and riff_size + 8 == len(data)
        and 20 + payload_size + payload_size % 2 == len(data)
        and (payload_size % 2 == 0 or data[-1] == 0)
    )


def scan_file(path: Path) -> list[dict[str, object]]:
    rel = path.resolve().relative_to(ROOT).as_posix()
    try:
        if path.suffix.lower() == ".webp" and is_simple_webp(path.read_bytes()):
            return []
        text = path.read_text(encoding="utf-8-sig")
    except (UnicodeError, OSError):
        return [{"path": rel, "line": 0, "rule": "unreadable_text", "severity": "high"}]
    return scan_text(rel, text, publication=rel.startswith(("content/", "collections/", "public/")))


def main() -> int:
    parser = argparse.ArgumentParser(description="Scan candidate files for privacy and secret leaks.")
    parser.add_argument("--path", action="append", default=[], help="Path to scan. Defaults to repository root.")
    parser.add_argument("--exclude", action="append", default=[], help="Path prefix to exclude from scanning.")
    args = parser.parse_args()

    excludes = normalize([*DEFAULT_EXCLUDES, *args.exclude])
    targets = iter_targets(normalize(args.path), excludes)
    findings: list[dict[str, object]] = []
    for target in targets:
        findings.extend(scan_file(target))

    payload = {
        "ok": not findings,
        "scanned_file_count": len(targets),
        "finding_count": len(findings),
        "findings": findings[:200],
        "excluded_paths": excludes,
    }
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0 if not findings else 3


if __name__ == "__main__":
    raise SystemExit(main())
