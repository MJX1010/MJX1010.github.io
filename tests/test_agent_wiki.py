"""本地 Wiki 的检索、引用、隐私边界与写入保护。"""
from pathlib import Path
import hashlib
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import agent_wiki as wiki


class AgentWikiTests(unittest.TestCase):
    def setUp(self):
        self.note = SimpleNamespace(
            path=wiki.VAULT / "游戏" / "测试主题.md", title="测试主题", rel_path="游戏/测试主题.md",
            frontmatter={"visibility": "public"},
            text="---\nvisibility: public\ntitle: 测试主题\n---\n\n## 结论\n\nUnity 与渲染预算。\n",
        )

    def test_exact_line_and_case_insensitive_match(self):
        with patch.object(wiki, "public_notes", return_value=[self.note]):
            rows = wiki.search("unity 渲染", "public", 1)
            self.assertEqual(rows[0]["line"], 8)
            self.assertEqual(rows[0]["path"], "游戏/测试主题.md")
            self.assertEqual(wiki.search("Unity 真机", "public", 3), [])

    def test_public_selection_excludes_drafts_and_private(self):
        private = SimpleNamespace(frontmatter={"visibility": "private"})
        draft = SimpleNamespace(frontmatter={"visibility": "public", "draft": True})
        with patch.object(wiki, "load_notes", return_value=[private, draft, self.note]):
            self.assertEqual(wiki.public_notes(), [self.note])

    def test_public_queries_do_not_open_local_archive(self):
        with patch.object(wiki, "local_notes", side_effect=AssertionError), \
                patch.object(wiki, "read_json", side_effect=AssertionError), \
                patch.object(wiki, "public_notes", return_value=[self.note]):
            self.assertTrue(wiki.search("渲染", "public", 1))

    def test_source_excerpts_preserve_refs_and_hide_urls(self):
        page = wiki.WIKI / "收藏" / "引擎.md"
        marker = wiki.ref_id("https://example.org/article")
        body = "- [Unity](<https://example.org/article?example=fixture>) ^" + marker
        with patch.object(Path, "glob", return_value=iter([page])), \
                patch.object(Path, "read_text", return_value=body):
            result = wiki.search("Unity", "links", 3)[0]["excerpt"]
            self.assertIn(marker, result)
            self.assertNotIn("fixture", result)
            self.assertNotIn("example.org", result)

    def test_write_requires_evidence_and_stays_in_private_area(self):
        for title in ("../外部", "x/y", "x:y", "a#b", " "):
            with self.assertRaises(ValueError):
                wiki.record(title, "结论", "限制", ["index"])
        with self.assertRaises(ValueError):
            wiki.record("合规标题", "结论", "限制", [])
        with self.assertRaises(ValueError):
            wiki.private_path(wiki.VAULT / "index.md")

    def test_evidence_must_resolve_and_duplicate_titles_are_rejected(self):
        with patch.object(wiki, "local_notes", return_value=[]), \
                patch.object(wiki, "public_notes", return_value=[self.note]), \
                patch.object(Path, "open", side_effect=AssertionError):
            with self.assertRaisesRegex(ValueError, "同名"):
                wiki.record("测试主题", "新的正文", "适用条件", [self.note.rel_path])
            with self.assertRaisesRegex(ValueError, "出处"):
                wiki.record("新主题", "新的正文", "适用条件", ["不在库中"])

    def test_index_is_stable_and_uses_unambiguous_paths(self):
        with patch.object(wiki, "local_notes", return_value=[]):
            body = wiki.index_body([self.note])
            self.assertIn("[[游戏/测试主题|测试主题]]", body)
            self.assertEqual(body, wiki.index_body([self.note]))

    def test_anchor_belongs_to_the_right_topic(self):
        page = wiki.WIKI / "收藏" / "引擎.md"
        rid = wiki.ref_id("https://example.org/engine")
        catalog = {rid: {"topic": "引擎"}}
        with patch.object(Path, "read_text", return_value="标题 ^" + rid + "\n"):
            link = wiki.resolve_evidence(rid, catalog, {wiki.relative(page): page})
            self.assertIn("引擎#^" + rid, link)
        with patch.object(Path, "read_text", return_value="无引用块\n"):
            with self.assertRaises(ValueError):
                wiki.resolve_evidence(rid, catalog, {wiki.relative(page): page})

    def test_immutable_source_is_reused_and_changes_are_reported(self):
        data = "性能采样记录".encode()
        source = Path("现场笔记.md")
        digest = hashlib.sha256(data).hexdigest()
        with patch.object(Path, "is_file", return_value=True), \
                patch.object(Path, "exists", return_value=True), \
                patch.object(Path, "mkdir"), patch.object(Path, "open", side_effect=AssertionError), \
                patch.object(Path, "read_bytes", side_effect=[data, data, data, b"corrupt"]):
            citation = wiki.archive_source(source)
            self.assertEqual(wiki.SNAPSHOT.findall("- " + citation), [digest])
            with self.assertRaisesRegex(ValueError, "校验失败"):
                wiki.archive_source(source)

    def test_unreadable_originals_are_not_archived(self):
        with patch.object(Path, "is_file", return_value=True):
            with self.assertRaises(ValueError):
                wiki.archive_source(Path("图片.png"))
            for data in (b"", b"  ", b"bad\0data", b"\xff"):
                with patch.object(Path, "read_bytes", return_value=data), self.assertRaises(ValueError):
                    wiki.archive_source(Path("source.txt"))


if __name__ == "__main__":
    unittest.main()
