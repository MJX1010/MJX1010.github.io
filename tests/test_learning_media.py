from pathlib import Path
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import privacy_preflight as privacy
import publication_guard as publication


class LearningMediaTests(unittest.TestCase):
    def test_standalone_frame_does_not_grant_publication_approval(self):
        path = ROOT / "learning/web/art/family-home.webp"
        self.assertEqual([], privacy.scan_file(path))
        findings = publication.check_bytes(path.relative_to(ROOT).as_posix(), path.read_bytes(), {})
        self.assertEqual(["unreviewed_binary"], [row["rule"] for row in findings])

    def test_metadata_and_truncated_images_still_require_review(self):
        frame = (ROOT / "learning/web/art/voice-turns.webp").read_bytes()
        self.assertTrue(privacy.is_simple_webp(frame))
        extended = bytearray(frame + b"EXIF\x04\x00\x00\x00test")
        extended[4:8] = (len(extended) - 8).to_bytes(4, "little")
        for data in (frame[:-1], frame + b"extra", extended, b"plain text"):
            self.assertFalse(privacy.is_simple_webp(data))

    def test_renaming_text_does_not_skip_the_text_rules(self):
        text = "password: PRIVATE_FIXTURE"
        with patch.object(Path, "read_bytes", return_value=text.encode()), \
             patch.object(Path, "read_text", return_value=text):
            hits = privacy.scan_file(ROOT / "content/fixture.webp")
        self.assertIn("credential_assignment", [row["rule"] for row in hits])
