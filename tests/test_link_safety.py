import json
import sys
import unittest
import urllib.error
from dataclasses import asdict
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import audit_external_links as audit
import privacy_preflight as privacy
import publication_guard as guard
import wiki_lint


class ShareLinkTests(unittest.TestCase):
    def test_public_notes_are_safe_before_the_first_network_request(self):
        offenders = [
            note.rel_path for note in wiki_lint.load_notes(ROOT / "content")
            if any(row["rule"] == "share_tracking" for row in
                   privacy.scan_text(note.rel_path, note.text, publication=True))
        ]
        self.assertEqual([], offenders)

    def test_private_share_fields_block_sources_without_echoing_their_values(self):
        for field in ("buvid", "mid", "up_id", "share_session_id", "vd_source",
                      "share_source", "from_spmid", "spm_id_from", "unique_k",
                      "share_medium", "share_plat", "spmid", "plat_id", "timestamp",
                      "share_tag", "share_from", "is_story_h5", "VD_SOURCE", "%6Did"):
            with self.subTest(field=field):
                url = f"https://www.bilibili.com/video/BV1demo/?p=2&{field}=PRIVATE_FIXTURE"
                hits = privacy.scan_text("content/demo.md", f"标题\n[示例]({url})", publication=True)
                self.assertEqual([("share_tracking", 2)], [(x["rule"], x["line"]) for x in hits])
                self.assertNotIn("PRIVATE_FIXTURE", json.dumps(hits))

    def test_html_json_and_short_links_are_checked_after_rendering(self):
        for value, name in [
            ('<a href="//m.bilibili.com/video/BV1demo?p=1&amp;mid=FIXTURE">视频</a>', "article.html"),
            ('<a href="https://b23.tv/test?share_session_id=FIXTURE">视频</a>', "article.html"),
            (r'{"url":"https:\/\/www.bilibili.com\/video\/BV1demo?p=2\u0026vd_source=FIXTURE"}', "index.json"),
            ('<a href="https://bilibili.com/video/BV1demo?p=2&#38;buvid=FIXTURE">链接</a>', "index.html"),
            ('<a href="https://b23.tv/demo?m&#105;d=FIXTURE">视频</a>', "index.html"),
            (r'{"url":"https://b23.tv/demo?m\u0069d=FIXTURE"}', "index.json"),
        ]:
            with self.subTest(value=value):
                rows = guard.check_bytes(name, value.encode(), {}, artifact=True)
                self.assertIn("share_tracking", [hit["rule"] for hit in rows])
                self.assertNotIn("FIXTURE", json.dumps(rows))

    def test_audit_keeps_playback_parameters_but_never_requests_or_reports_tracking(self):
        url = "https://www.bilibili.com/video/BV1demo/?p=2&BuViD=PRIVATE_FIXTURE&t=37&mid=PRIVATE_FIXTURE#reply"
        seen = []

        def fake_probe(target, timeout):
            seen.append(target)
            return "broken", 404, "GET", target + "&share_session_id=PRIVATE_FIXTURE"

        with patch.object(audit, "probe_url", fake_probe):
            result = audit.audit_one(url, [audit.LinkRef("content/video.md", 3, url)], 1)
        self.assertEqual(["https://www.bilibili.com/video/BV1demo?p=2&t=37"], seen)
        self.assertNotIn("PRIVATE_FIXTURE", json.dumps(asdict(result)))
        self.assertNotIn("PRIVATE_FIXTURE", audit.render_markdown([result], 1))

    def test_adjacent_links_keep_delimiters_labels_and_functional_fields(self):
        raw = "[A](https://b23.tv/v?p=1)[B](https://b23.tv/v?mid=FIXTURE)"
        self.assertEqual("[A](https://b23.tv/v?p=1)[B](https://b23.tv/v)", privacy.clean_share_links(raw))
        self.assertTrue(privacy.scan_text("content/a.md", raw, publication=True))
        self.assertEqual("https://b23.tv/v?p=2&t=5", audit.normalize_url("https://b23.tv/v?p=2&amp;t=5"))
        self.assertNotIn("FIXTURE", audit.normalize_url("https://b23.tv./v?mid=FIXTURE"))

    def test_redirects_strip_sharing_fields_and_do_not_follow_private_targets(self):
        initial = audit.build_request("https://b23.tv/sample?mid=FIXTURE", "GET")
        self.assertNotIn("FIXTURE", initial.full_url)
        handler = audit.AuditRedirectHandler()
        public = handler.redirect_request(initial, None, 302, "", {}, "https://www.bilibili.com/video/BV1demo?p=2&buvid=FIXTURE")
        self.assertEqual("https://www.bilibili.com/video/BV1demo?p=2", public.full_url)
        self.assertIsNone(handler.redirect_request(initial, None, 302, "", {}, "http://localhost/account"))

    def test_parentheses_in_values_do_not_hide_tracking_or_break_markdown(self):
        url = "https://www.bilibili.com/video/BV1demo?p=2&title=Demo(1)&mid=PRIVATE_FIXTURE"
        note = f"[教程]({url})[其他](https://example.org/)"
        safe = "https://www.bilibili.com/video/BV1demo?p=2&title=Demo%281%29"
        self.assertEqual(f"[教程]({safe})[其他](https://example.org/)", privacy.clean_share_links(note))
        self.assertIn("share_tracking", [x["rule"] for x in guard.check_bytes(
            "article.html", f'<a href="{url}">教程</a>'.encode(), {}, artifact=True)])
        initial = audit.build_request("https://b23.tv/demo", "GET")
        redirect = audit.AuditRedirectHandler().redirect_request(initial, None, 302, "", {}, url)
        self.assertEqual(safe, redirect.full_url)
        self.assertEqual(safe, audit.normalize_url(url))
        with patch.object(audit, "probe_url", return_value=("broken", 404, "GET", url)):
            result = audit.audit_one(url, [audit.LinkRef("demo.md", 1, url)], 1)
        self.assertNotIn("PRIVATE_FIXTURE", json.dumps(asdict(result)))
        self.assertNotIn("PRIVATE_FIXTURE", audit.render_markdown([result], 1))

    def test_credential_queries_are_not_sent_or_echoed_even_on_other_hosts(self):
        for key in ("access_token", "refresh_token", "client_secret", "api_key"):
            with self.subTest(key=key):
                raw = f"https://example.org/docs?topic=graphics&{key}=PRIVATE_FIXTURE"
                self.assertEqual("https://example.org/docs?topic=graphics", audit.build_request(raw, "GET").full_url)
                self.assertTrue(privacy.scan_text("content/demo.md", raw, publication=True))

    def test_punctuation_before_a_private_field_cannot_truncate_the_check(self):
        for query in ["title=O'Reilly", "filter[]=1", "title=Demo(1)", "tags[0]=A", "part=2&amp;t=3"]:
            with self.subTest(query=query):
                url = f"https://www.bilibili.com/video/BV1demo?{query}&access_token=PRIVATE_FIXTURE"
                link = f'<a href="{url}">视频</a>'
                self.assertTrue(privacy.scan_text("article.html", link, publication=True))
                with patch.object(audit, "probe_url", return_value=("broken", 404, "GET", url)):
                    record = audit.audit_one(url, [audit.LinkRef("demo.md", 1, "来自 " + url)], 1)
                self.assertNotIn("PRIVATE_FIXTURE", json.dumps(asdict(record)))
                self.assertNotIn("PRIVATE_FIXTURE", audit.render_markdown([record], 1))

    def test_errors_do_not_include_the_url_from_a_network_exception(self):
        with patch.object(audit, "perform_request", side_effect=TimeoutError("PRIVATE_FIXTURE")):
            result = audit.audit_one("https://b23.tv/demo", [], 1)
        self.assertEqual("error", result.status)
        self.assertNotIn("PRIVATE_FIXTURE", json.dumps(asdict(result)))

    def test_only_confirmed_missing_pages_are_classified_as_broken(self):
        url = "https://example.org/article"
        for code, expected in [(403, "auth"), (404, "broken"), (410, "broken"),
                               (429, "review"), (500, "review"), (521, "review")]:
            with self.subTest(code=code):
                error = urllib.error.HTTPError(url, code, "Unreachable", {}, None)
                with patch.object(audit, "perform_request", side_effect=error):
                    result = audit.audit_one(url, [], 1)
                self.assertEqual((expected, code), (result.status, result.http_status))

    def test_get_can_confirm_a_page_that_rejects_head_requests(self):
        url = "https://example.org/article"
        head_error = urllib.error.HTTPError(url, 405, "Only GET", {}, None)
        with patch.object(audit, "perform_request", side_effect=[head_error, (200, url)]):
            result = audit.audit_one(url, [], 1)
        self.assertEqual(("ok", "GET", 200), (result.status, result.method, result.http_status))

    def test_functional_queries_and_unrelated_hosts_are_allowed(self):
        for url in ("https://www.bilibili.com/video/BV1demo/?p=3&t=5#reply",
                    "https://space.bilibili.com/123/lists/456?type=season",
                    "https://mp.weixin.qq.com/s?mid=123&idx=1",
                    "https://bilibili.com.example.org/page?mid=123"):
            self.assertEqual([], privacy.scan_text("content/demo.md", url, publication=True))
            self.assertEqual(url.rstrip("/").split("#")[0].replace("/?","?"), audit.normalize_url(url))

    def test_public_audit_ignores_local_only_notes_and_template_urls(self):
        paths = [Path("content/article.md"), Path("content/private/demo.md"),
                 Path("content/_meta/reading.md"), Path("content/.obsidian/state.md"),
                 Path("content/templates/demo.md")]
        with patch.object(Path, "rglob", return_value=paths):
            self.assertEqual([paths[0]], list(audit.iter_markdown_files(Path("content"))))


class TagTests(unittest.TestCase):
    def test_tags_are_checked_in_rendered_index_including_inline_hashtags(self):
        data = {"a": {"tags": ["AI/模型"]}, "b": {"tags": ["ai/工具"]}}
        rows = guard.check_bytes("static/contentIndex.json", json.dumps(data).encode(), {}, artifact=True)
        self.assertIn("tag_case_collision", [row["rule"] for row in rows])
        data["b"]["tags"] = ["AI/工具"]
        self.assertEqual([], guard.check_bytes("static/contentIndex.json", json.dumps(data).encode(), {}, artifact=True))

    def test_yaml_and_inline_tag_lists_agree(self):
        for header in ("tags:\n- Unity\n- iOS", "tags:\n    - Unity\n    - iOS", "tag: [Unity, 'iOS']"):
            meta, _, _ = wiki_lint.parse_frontmatter("---\n" + header + "\n---\n")
            self.assertEqual(["Unity", "iOS"], wiki_lint.note_tags(meta))

    def test_case_collision_is_reported_for_two_notes_and_parent_tags(self):
        first = wiki_lint.Note(Path("a.md"), "a.md", "", {}, "", "A", ["AI", "Unity/渲染"])
        other = wiki_lint.Note(Path("b.md"), "b.md", "", {}, "", "B", ["ai", "unity/物理"])
        issues = wiki_lint.lint_tag_case([first, other])
        self.assertEqual(2, len(issues))
        self.assertEqual({Path("b.md")}, {issue.path for issue in issues})
        self.assertTrue(all(issue.level == "error" for issue in issues))
        other.tags = ["AI", "Unity/物理", "iOS"]
        self.assertEqual([], wiki_lint.lint_tag_case([first, other]))

    def test_public_tags_use_one_spelling_per_path(self):
        tags = [tag for note in wiki_lint.load_notes(ROOT / "content") for tag in note.tags]
        for key in ("AI", "Android", "iOS", "Unity"):
            self.assertEqual({key}, {tag for tag in tags if tag.casefold() == key.casefold()})


if __name__ == "__main__":
    unittest.main()
