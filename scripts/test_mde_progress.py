"""Focused regression tests for the read-only progress projection."""

import importlib.util
import json
import re
import sys
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from unittest.mock import patch
import tempfile
import unittest
from pathlib import Path

SPEC = importlib.util.spec_from_file_location(
    "mde_progress", Path(__file__).with_name("mde-progress.py")
)
progress = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(progress)


def source(*rows):
    return "## 5. Complete Linear execution register\n### 1 — Core\n" + "\n".join(rows) + "\n## 6. Dependencies\n"


def row(key, status, score):
    return f"| [{key}](https://linear.app/amo100/issue/{key}) · Title | Outcome | {status} | {score} | Evidence | Missing | PR | Next | — |"


class ProgressTests(unittest.TestCase):
    def setUp(self):
        self.roadmap = progress.roadmap_rows(source(
            row("SAN-1", "In Progress; Linear Done", "50%"),
            row("SAN-2", "Not Started; Linear Todo", "0%"),
            row("SAN-3", "Epic roll-up; Linear Backlog", "29%"),
            row("SAN-4", "Canceled; Linear Canceled", "N/A"),
            row("SAN-5", "Completed; Linear Done", "100%"),
        ))

    def test_reviewed_stage_not_linear_status_and_exclusions(self):
        report = progress.report(self.roadmap, [])
        self.assertIn("Evidence-stage average: 50%", report)
        self.assertIn("3 scored delivery records; 2", report)
        self.assertIn("Verified complete: 1/3 (33%)", report)
        self.assertNotIn("[SAN-3]", report)
        self.assertNotIn("[SAN-4]", report)
        self.assertIn("Linear Done | 50%", report)

    def test_queue_state_and_review_separation(self):
        queue = progress.queue_rows([
            {"id": "san-1", "assignee": "worker", "claimId": "do-not-print", "leaseExpiresAt": 2000},
            {"id": "san-2", "blockedBy": ["san-1"]},
            {"id": "san-1-review", "tags": ["review"]},
            {"id": "native-generated", "body": "https://linear.app/amo100/issue/SAN-999"},
        ], now_ms=1000)
        report = progress.report(self.roadmap, queue)
        self.assertIn("Claimed: **1**", report)
        self.assertIn("Blocked: **1**", report)
        self.assertIn("Available: **2**", report)
        self.assertIn("san-1 | [SAN-1](https://linear.app/amo100/issue/SAN-1) | Claimed | Yes | 50%", report)
        self.assertIn("san-2 | [SAN-2](https://linear.app/amo100/issue/SAN-2) | Blocked | No | 0%", report)
        self.assertIn("san-1-review | [SAN-1](https://linear.app/amo100/issue/SAN-1) | Available | No | —", report)
        self.assertNotIn("do-not-print", report)
        self.assertIn("SAN-999) | Available | No | —", report)

    def test_invalid_and_duplicate_scores_fail_closed(self):
        for bad in ("49%", "N/A", "101%"):
            with self.assertRaises(ValueError):
                progress.roadmap_rows(source(row("SAN-1", "In Progress", bad)))
        with self.assertRaises(ValueError):
            progress.roadmap_rows(source(row("SAN-1", "Done", "100%"), row("SAN-1", "Done", "100%")))
        with self.assertRaises(ValueError):
            progress.roadmap_rows("no register")

    def test_register_renumbering_spacing_and_final_section(self):
        first = row("SAN-1", "Done", "100%")
        second = row("SAN-2", "Todo", "0%").replace("| [SAN-", "|  [SAN-", 1)
        original = source(first, second)
        expected = progress.roadmap_rows(original)
        self.assertEqual(set(expected), {"SAN-1", "SAN-2"})
        renumbered = original.replace("## 5.", "## 12.").replace("## 6.", "## 13.")
        self.assertEqual(progress.roadmap_rows(renumbered), expected)
        final = original.split("## 6. Dependencies")[0]
        self.assertEqual(progress.roadmap_rows(final), expected)
        unnumbered = final.replace("## 5. ", "## ")
        self.assertEqual(progress.roadmap_rows(unnumbered), expected)

    def test_native_dependency_ids_and_tag_membership(self):
        queue = progress.queue_rows([
            {"id": "generated-id", "body": "https://linear.app/amo100/issue/SAN-1"},
            {"id": "san-1-review", "tags": ["review"]},
            {"id": "san-2", "blockedBy": ["generated-id"]},
            {"id": "san-9", "blockedBy": ["san-1-review"]},
            {"id": "san-10", "blockedBy": ["completed-id"], "tags": ["review-override"]},
        ])
        self.assertEqual([record["state"] for record in queue],
                         ["Available", "Available", "Blocked", "Blocked", "Available"])
        self.assertFalse(queue[-1]["review"])
        for field in ("tags", "blockedBy"):
            for value in ("review", 123, False, {}, [123], [[]]):
                with self.subTest(field=field, value=value), self.assertRaisesRegex(ValueError, field):
                    progress.queue_rows([{"id": "san-1", field: value}])

    def test_native_clear_and_malformed_queue_metadata(self):
        rows = progress.queue_rows([
            {"id": "san-1", "blockedBy": [""], "blocked": " "},
            {"id": "san-2", "assignee": "worker", "leaseExpiresAt": None},
        ], now_ms=1000)
        self.assertEqual([r["state"] for r in rows], ["Available", "Claimed"])
        self.assertEqual(rows[0]["dependencies"], [])
        for field, value in (("priority", 1), ("priority", "P4"), ("body", []),
                             ("blocked", 1), ("assignee", True)):
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, field):
                progress.queue_rows([{"id": "san-1", field: value}])

    def test_duplicate_implementation_rejected(self):
        with self.assertRaises(ValueError):
            progress.queue_rows([{"id": "san-1"}, {"id": "generated", "body": "https://linear.app/amo100/issue/SAN-1"}])

    def test_candidate_reconciliation(self):
        queue = progress.queue_rows([{"id": "san-1"}, {"id": "san-2-review"}])
        def issue(key, status="unstarted", owner=None, delegate=None):
            return {"id": key, "statusType": status, "assignee": owner, "delegate": delegate}
        self.assertEqual(progress.candidates(self.roadmap, queue, [
            issue("SAN-1"), issue("SAN-2"), issue("SAN-3"), issue("SAN-4", "canceled"),
            issue("SAN-5"), issue("SAN-6", owner="owner"),
            issue("SAN-7", delegate="agent"), issue("SAN-8", "started"),
            issue("SAN-9", "backlog"),
        ]), ["SAN-2", "SAN-9"])

    def test_partial_or_ambiguous_inputs_rejected(self):
        with self.assertRaises(ValueError):
            progress.candidates(self.roadmap, [], [{"id": "SAN-2", "statusType": "unstarted"}])
        with self.assertRaises(ValueError):
            progress.candidates(self.roadmap, progress.queue_rows([{"id": "unmapped"}]), [])
        issue = {"id": "SAN-2", "statusType": "unstarted", "assignee": None, "delegate": None}
        with self.assertRaises(ValueError):
            progress.candidates(self.roadmap, [], [issue, issue])

    def test_expired_claim_and_blocked_precedence(self):
        queue = progress.queue_rows([
            {"id": "san-1", "assignee": "worker", "leaseExpiresAt": 1000},
            {"id": "san-2", "assignee": "worker", "leaseExpiresAt": 2000, "blockedBy": ["san-1"]},
            {"id": "san-9", "assignee": "worker", "leaseExpiresAt": 2000, "blocked": "hold"},
        ], now_ms=1000)
        self.assertEqual([r["state"] for r in queue], ["Available", "Blocked", "Blocked"])
        legacy = progress.queue_rows([{"id": "san-1", "assignee": "worker"}], now_ms=1000)
        self.assertEqual(legacy[0]["state"], "Claimed")
        for invalid in ("2000", True, float("inf")):
            with self.assertRaises(ValueError):
                progress.queue_rows([{"id": "san-1", "assignee": "worker", "leaseExpiresAt": invalid}])

    def test_blocked_claims_count_independently(self):
        queue = progress.queue_rows([
            {"id": "san-1", "assignee": "worker", "leaseExpiresAt": 1000},
            {"id": "san-2", "assignee": "worker", "leaseExpiresAt": 2000, "blockedBy": ["san-1"]},
            {"id": "san-9", "assignee": "worker", "blocked": "hold"},
        ], now_ms=1000)
        report = progress.report(self.roadmap, queue)
        self.assertIn("Claimed: **2**", report)
        self.assertIn("Blocked: **2**", report)
        self.assertIn("Available: **1**", report)
        self.assertIn("SAN-2) | Blocked | Yes | 0%", report)
        self.assertIn("SAN-9) | Blocked | Yes | —", report)
        self.assertIn("SAN-1) | Available | No | 50%", report)

    def test_report_rejects_empty_scores(self):
        for roadmap in ({}, {"SAN-1": {"score": None}}):
            with self.assertRaisesRegex(ValueError, "No scored roadmap records"):
                progress.report(roadmap, [])

    def test_cli_errors_are_clear_and_fail_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            roadmap = root / "roadmap.md"
            queue = root / "queue.json"
            for roadmap_text, queue_text, expected in (
                (None, "[]", "No such file"),
                ("bad", "[]", "Roadmap execution register missing"),
                (source(row("SAN-1", "Done", "100%")), "{", "Expecting property name"),
                (source(row("SAN-1", "Done", "100%")), json.dumps([{"id": "san-1", "blockedBy": 123}]), "Invalid blockedBy"),
                (source(row("SAN-1", "Done", "100%")), json.dumps([{"id": "san-1", "tags": "review"}]), "Invalid tags"),
            ):
                if roadmap_text is not None:
                    roadmap.write_text(roadmap_text, encoding="utf-8")
                queue.write_text(queue_text, encoding="utf-8")
                argv = ["mde-progress.py", "--roadmap", str(roadmap), "--queue-json", str(queue)]
                stdout, stderr = StringIO(), StringIO()
                with patch.object(sys, "argv", argv), redirect_stdout(stdout), redirect_stderr(stderr):
                    with self.assertRaises(SystemExit) as failure:
                        progress.main()
                self.assertEqual(failure.exception.code, 2)
                self.assertIn(expected, stderr.getvalue())
                self.assertNotIn("Traceback", stderr.getvalue())
                self.assertEqual(stdout.getvalue(), "")

    def test_malformed_records_and_markdown(self):
        for task in ({}, None, {"id": "[fake](https://evil.invalid)"}):
            with self.assertRaises(ValueError):
                progress.queue_rows([task])
        self.assertEqual(progress.cell("&lt; <tag>"), "&amp;lt; &lt;tag&gt;")
        self.assertEqual(progress.cell("[fake](url)|"), r"\[fake\]\(url\)\|")
        valid = {"id": "SAN-2", "statusType": "unstarted", "assignee": None, "delegate": None}
        for key in valid:
            with self.assertRaises(ValueError):
                progress.candidates(self.roadmap, [], [{k: v for k, v in valid.items() if k != key}])

    def test_stale_evidence_fails_but_live_queue_drift_does_not(self):
        snapshot = progress.report(self.roadmap, progress.queue_rows([{"id": "san-1"}]))
        progress.check_evidence(self.roadmap, snapshot)
        for stale in (snapshot.replace("Evidence-stage average: 50%", "Evidence-stage average: 75%"),
                      snapshot.replace("Linear Done | 50%", "Linear Done | 75%"),
                      snapshot.replace("## Delivery phases", "## Wrong heading")):
            with self.assertRaises(ValueError):
                progress.check_evidence(self.roadmap, stale)
        changed = dict(self.roadmap)
        changed["SAN-1"] = dict(changed["SAN-1"], score=75)
        with self.assertRaises(ValueError):
            progress.check_evidence(changed, snapshot)

    def test_actual_repository_register(self):
        root = Path(__file__).resolve().parents[1]
        text = (root / "docs/mde/roadmap.md").read_text(encoding="utf-8")
        rows = progress.roadmap_rows(text)
        register = re.split(r"^## (?:\d+\. )?Complete Linear execution register\s*$", text, maxsplit=1, flags=re.M)[1]
        register = re.split(r"^## ", register, maxsplit=1, flags=re.M)[0]
        expected = re.findall(r"^\|\s*\[(SAN-\d+)\]", register, re.M)
        self.assertEqual(set(rows), set(expected))
        self.assertEqual(len(rows), len(expected))
        self.assertGreater(len(rows), 1)
        self.assertIn("SAN-1761", rows)
        self.assertIn("Evidence-stage average:", progress.report(rows, []))


if __name__ == "__main__":
    unittest.main()
