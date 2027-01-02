#!/usr/bin/env python3
"""Minimal offline unit tests for the routine pipeline using synthetic placeholders."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))

import fetch_notice  # noqa: E402
import parse_pdf  # noqa: E402
import validate_qa  # noqa: E402


def make_entry(**overrides):
    base = {
        "day": "sun",
        "startTime": "08:30",
        "endTime": "10:00",
        "courseCode": "TST101",
        "courseTitle": None,
        "room": "R-101",
        "teacherInitial": "ABC",
        "batch": "70",
        "section": "B",
        "labGroup": None,
    }
    base.update(overrides)
    return base


class TestPiiScrubbing(unittest.TestCase):
    def test_scrubs_synthetic_pii_and_counts_only(self) -> None:
        counts: dict[str, int] = {}
        raw = (
            "Contact: example.user@example.org\n"
            "Phone: 01700000000\n"
            "Student ID: 000-00-0000\n"
            "Student Name: Sample Person"
        )
        scrubbed = parse_pdf.scrub_pii(raw, counts)
        self.assertNotIn("example.user@example.org", scrubbed)
        self.assertNotIn("01700000000", scrubbed)
        self.assertNotIn("000-00-0000", scrubbed)
        self.assertNotIn("Sample Person", scrubbed)
        self.assertIn("[REDACTED_EMAIL]", scrubbed)
        self.assertIn("[REDACTED_PHONE]", scrubbed)
        self.assertIn("[REDACTED_ID]", scrubbed)
        self.assertIn("[REDACTED_CONTACT]", scrubbed)
        self.assertGreaterEqual(counts.get("email", 0), 1)
        self.assertGreaterEqual(counts.get("phone", 0), 1)
        self.assertGreaterEqual(counts.get("student_id", 0), 1)
        self.assertGreaterEqual(counts.get("labeled_contact", 0), 1)


class TestDeferredStateWrite(unittest.TestCase):
    def test_write_state_from_report_only_updates_when_called(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            state_path = tmp_path / "last_seen.json"
            report_path = tmp_path / "qa_fetch.json"
            report_path.write_text(
                json.dumps(
                    {
                        "checked_at": "2027-01-02T04:00:00Z",
                        "departments": [
                            {
                                "department": "cse",
                                "latest_notice": {
                                    "id": 9999,
                                    "slug": "synthetic-routine",
                                    "title": "Synthetic Class Routine",
                                    "notice_category": "Class Schedule",
                                    "create_at": "01 Jan, 2027",
                                    "detail_url": "https://example.org/notice/synthetic",
                                    "pdf_url": "https://example.org/routine.pdf",
                                    "sha256": "a" * 64,
                                    "status": "new_or_updated",
                                },
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )
            self.assertFalse(state_path.exists())
            rc = fetch_notice.write_state_from_report(report_path, state_path, semester="Fall 2026")
            self.assertEqual(rc, 0)
            self.assertTrue(state_path.exists())
            saved = json.loads(state_path.read_text(encoding="utf-8"))
            self.assertEqual(saved["departments"]["cse"]["notice_id"], 9999)
            self.assertEqual(saved["departments"]["cse"]["semester"], "Fall 2026")
            self.assertEqual(saved["departments"]["cse"]["sha256"], "a" * 64)


class TestValidateQa(unittest.TestCase):
    def test_clean_routine_passes(self) -> None:
        data = {
            "department": "cse",
            "semester": "Fall 2026",
            "entries": [make_entry()],
        }
        res = validate_qa.validate_routine(data)
        self.assertEqual(res["status"], "pass")
        self.assertEqual(res["failCount"], 0)
        self.assertEqual(res["warnCount"], 0)

    def test_invalid_time_order_fails(self) -> None:
        data = {
            "department": "cse",
            "semester": "Fall 2026",
            "entries": [make_entry(startTime="11:30", endTime="10:00")],
        }
        res = validate_qa.validate_routine(data)
        self.assertEqual(res["status"], "fail")
        self.assertTrue(any(i["rule"] == "time_order" for i in res["issues"]))

    def test_duplicate_warns(self) -> None:
        data = {
            "department": "cse",
            "semester": "Fall 2026",
            "entries": [make_entry(), make_entry()],
        }
        res = validate_qa.validate_routine(data)
        self.assertEqual(res["status"], "warn")
        self.assertTrue(any(i["rule"] == "duplicate_entry" for i in res["issues"]))

    def test_overlap_warns(self) -> None:
        data = {
            "department": "cse",
            "semester": "Fall 2026",
            "entries": [
                make_entry(startTime="08:30", endTime="10:00", courseCode="TST101"),
                make_entry(startTime="09:30", endTime="11:00", courseCode="TST102"),
            ],
        }
        res = validate_qa.validate_routine(data)
        self.assertEqual(res["status"], "warn")
        rules = {i["rule"] for i in res["issues"]}
        self.assertIn("overlap_room", rules)
        self.assertIn("overlap_section", rules)

    def test_pii_leak_fails(self) -> None:
        data = {
            "department": "cse",
            "semester": "Fall 2026",
            "entries": [make_entry(room="R-101 sample@example.org")],
        }
        res = validate_qa.validate_routine(data)
        self.assertEqual(res["status"], "fail")
        self.assertTrue(any(i["rule"] == "pii_leak" for i in res["issues"]))

    def test_markdown_report_renders(self) -> None:
        data = {
            "department": "cse",
            "semester": "Fall 2026",
            "entries": [make_entry(unreadable=True, batch=None, section=None)],
        }
        res = validate_qa.validate_routine(data)
        md = validate_qa.render_markdown_report(res, department="cse", semester="Fall 2026")
        self.assertIn("## Routine QA report", md)
        self.assertIn("unreadable_entry", md)


if __name__ == "__main__":
    unittest.main()
