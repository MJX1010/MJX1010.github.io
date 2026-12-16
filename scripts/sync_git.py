#!/usr/bin/env python3
"""Stage a scoped set of git changes, commit, and optionally push."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DEFAULT_EXCLUDES = ["_temp", "g", "weread-analysis"]


def run_git(*args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", *args],
        cwd=ROOT,
        check=check,
        text=True,
        encoding="utf-8",
        capture_output=True,
    )


def get_branch() -> str:
    result = run_git("rev-parse", "--abbrev-ref", "HEAD")
    return result.stdout.strip()


def get_status_lines() -> list[str]:
    result = run_git("status", "--short", "--branch")
    return [line.rstrip() for line in result.stdout.splitlines() if line.strip()]


def get_changed_paths() -> list[str]:
    result = run_git("-c", "core.quotePath=false", "status", "--porcelain=v1", "--untracked-files=all")
    paths: list[str] = []
    for line in result.stdout.splitlines():
        if len(line) < 4:
            continue
        raw_path = line[3:]
        if " -> " in raw_path:
            raw_path = raw_path.split(" -> ", 1)[1]
        paths.append(raw_path)
    return paths


def normalize_paths(items: list[str]) -> list[str]:
    normalized: list[str] = []
    for item in items:
        cleaned = item.strip().replace("\\", "/").rstrip("/")
        if cleaned:
            normalized.append(cleaned)
    return normalized


def is_under(path: str, scopes: list[str]) -> bool:
    return any(path == scope or path.startswith(f"{scope}/") for scope in scopes)


def has_staged_changes() -> bool:
    result = run_git("diff", "--cached", "--quiet", check=False)
    return result.returncode != 0


def publication_guard(*args: str) -> dict[str, object]:
    result = subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "publication_guard.py"), *args],
        cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
    )
    payload = json.loads(result.stdout or "{}")
    if result.returncode or not payload.get("ok", False):
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        raise SystemExit(result.returncode or 3)
    return payload


def commit(message: str) -> str:
    run_git("commit", "-m", message)
    result = run_git("rev-parse", "--short", "HEAD")
    return result.stdout.strip()


def push(branch: str) -> str:
    result = run_git("push", "--set-upstream", "origin", f"HEAD:refs/heads/{branch}")
    return result.stdout.strip() or result.stderr.strip() or "git push succeeded"


def main() -> int:
    parser = argparse.ArgumentParser(description="Stage scoped changes, commit, and push.")
    parser.add_argument("--message", required=True, help="Commit message.")
    parser.add_argument("--path", action="append", default=[], help="Explicit path to stage.")
    parser.add_argument(
        "--exclude",
        action="append",
        default=[],
        help="Path prefix to exclude from the dirty-worktree warning.",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Stage the whole worktree. Use carefully when unrelated changes exist.",
    )
    parser.add_argument(
        "--no-push",
        action="store_true",
        help="Create the commit but skip git push.",
    )
    args = parser.parse_args()

    scopes = normalize_paths(args.path)
    excludes = normalize_paths([*DEFAULT_EXCLUDES, *args.exclude])
    branch = get_branch()
    if not args.no_push and branch in {"main", "HEAD"}:
        print(json.dumps({"ok": False, "reason": "push_requires_release_branch"}, ensure_ascii=False))
        return 2
    status_before = get_status_lines()
    changed_paths = get_changed_paths()
    unexpected = [
        path
        for path in changed_paths
        if not is_under(path, excludes) and not args.all and (not scopes or not is_under(path, scopes))
    ]

    if unexpected:
        print(
            json.dumps(
                {
                    "ok": False,
                    "reason": "unexpected_changes_outside_scope",
                    "branch": branch,
                    "unexpected_paths": unexpected,
                    "status": status_before,
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 2

    if args.all:
        run_git("add", "-A", "--", ".", *(f":(exclude){path}" for path in excludes))
    elif scopes:
        run_git("add", "--", *scopes)
    else:
        print(
            json.dumps(
                {
                    "ok": False,
                    "reason": "missing_scope",
                    "branch": branch,
                    "message": "Use --path for scoped staging or --all for the whole worktree.",
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 2

    if not has_staged_changes():
        print(
            json.dumps(
                {
                    "ok": False,
                    "reason": "nothing_staged",
                    "branch": branch,
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 2

    staged_paths = [path for path in run_git("diff", "--cached", "--name-only", "-z").stdout.split("\0") if path]
    outside_scope = [
        path for path in staged_paths
        if (args.all and is_under(path, excludes)) or (not args.all and not is_under(path, scopes))
    ]
    if outside_scope:
        print(json.dumps({"ok": False, "reason": "staged_paths_outside_scope", "paths": outside_scope}, ensure_ascii=False))
        return 2
    publication_guard("--staged")
    commit_hash = commit(args.message)
    push_result = "push skipped"
    if not args.no_push:
        publication_guard("--range", "origin/main..HEAD")
        push_result = push(branch)

    status_after = get_status_lines()
    recent_log = run_git("log", "--oneline", "--decorate", "-n", "3").stdout.splitlines()
    print(
        json.dumps(
            {
                "ok": True,
                "branch": branch,
                "commit": commit_hash,
                "message": args.message,
                "pushed": not args.no_push,
                "push_result": push_result,
                "privacy_scan": {"finding_count": 0},
                "status_before": status_before,
                "status_after": status_after,
                "recent_log": recent_log,
                "scoped_paths": scopes,
                "excluded_paths": excludes,
            },
            ensure_ascii=False,
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
