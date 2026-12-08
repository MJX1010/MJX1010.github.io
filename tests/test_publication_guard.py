import contextlib
import hashlib
import io
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import publication_guard as guard


class PublicationGuardTests(unittest.TestCase):
    def test_only_explicit_public_note_can_enter_git_or_site(self):
        for header in (b"", b"visibility: private\n", b"visibility: internal\n", b"visibility: pii\n",
                       b"visibility: public\ndraft: true\n"):
            text = b"---\n" + header + b"---\nThis is a fixture"
            self.assertIn("note_requires_public_visibility",
                          [hit["rule"] for hit in guard.check_bytes("content/fixture.md", text, {})])
        clean = b"---\nvisibility: public\n---\nA public study note."
        self.assertEqual(guard.check_bytes("content/fixture.md", clean, {}), [])

    def test_accounts_and_ordinary_password_are_blocked_without_echo(self):
        fake = "账号：fixture-user\n密码：FIXTURE_ONLY_VALUE_2026"
        data = ("---\nvisibility: public\n---\n" + fake).encode()
        result = guard.check_bytes("content/fixture.md", data, {})
        self.assertEqual([row["rule"] for row in result], ["credential_assignment", "credential_assignment"])
        for line in fake.splitlines():
            self.assertNotIn(line, json.dumps(result, ensure_ascii=False))

    def test_environment_reference_is_a_reusable_example(self):
        self.assertEqual(guard.check_bytes("content/note.md", b"---\nvisibility: public\n---\npassword: ${APP_PASSWORD}\n", {}), [])

    def test_rendered_html_and_embedded_data_are_checked(self):
        html = "<p><b>密码：</b>FIXTURE_VALUE</p>".encode()
        self.assertIn("presented_credential",
                      [row["rule"] for row in guard.check_bytes("index.html", html, {}, artifact=True)])
        inline = b"""<script type="application/json">{"user":{"password":"FIXTURE_VALUE"}}</script>"""
        self.assertIn("structured_private_value",
                      [row["rule"] for row in guard.check_bytes("index.html", inline, {}, artifact=True)])
        data = b"""{"user":{"password":"FIXTURE_VALUE"}}"""
        self.assertIn("structured_private_value",
                      [row["rule"] for row in guard.check_bytes("index.json", data, {}, artifact=True)])

    def test_binary_needs_exact_review_digest(self):
        path = "content/assets/figure.png"
        data = b"\0image"
        approved = {path: hashlib.sha256(data).hexdigest()}
        self.assertEqual(guard.check_bytes(path, data, approved), [])
        self.assertEqual(guard.check_bytes(path, data + b"changed", approved)[0]["rule"], "unreviewed_binary")

    def test_private_paths_are_blocked_including_final_output(self):
        for filename in ("private/local.md", "content/.env", "collections/key.pem", "_workspace_notes/topic.md"):
            self.assertEqual(guard.check_bytes(filename, b"", {}, artifact=True)[0]["rule"], "private_path")

    def test_staged_blob_wins_over_clean_working_tree(self):
        manifest = guard.MEDIA_MANIFEST
        raw = b"---\nvisibility: public\n---\npassword: FIXTURE_ONLY_VALUE_2026\n"

        def fake_git(*args):
            if args[0] == "diff":
                return b"content/fixture.md\0"
            if args[0] == "ls-files":
                return (f"100644 aaaa 0\t{manifest}\0" + "100644 bbbb 0\tcontent/fixture.md\0").encode()
            return b"{}" if args[2] == "aaaa" else raw

        with patch.object(guard, "git", side_effect=fake_git):
            result = guard.stage_findings()
        self.assertEqual(result[0]["rule"], "credential_assignment")

    def test_capture_missing_read_is_a_failure(self):
        stream = io.StringIO()
        with patch.object(guard, "stage_findings", side_effect=OSError("unreadable")), \
             patch.object(sys, "argv", ["script", "--staged"]), contextlib.redirect_stdout(stream):
            self.assertEqual(guard.main(), 2)
        self.assertEqual(json.loads(stream.getvalue())["reason"], "publication_check_failed")


if __name__ == "__main__":
    unittest.main()
