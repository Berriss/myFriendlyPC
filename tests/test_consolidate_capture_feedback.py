import base64
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import consolidate_capture_feedback as consolidator  # noqa: E402


class TestConsolidateCaptureFeedback(unittest.TestCase):
    def _valid_desc(self, fill: int = 120) -> str:
        return base64.b64encode(bytes([fill]) * (16 * 8 * 3)).decode("ascii")

    def test_plan_daily_snapshots_accepts_deduplicates_and_flags_invalid(self):
        desc_a = self._valid_desc(90)
        desc_b = self._valid_desc(140)
        pending = [
            (
                "d1",
                {
                    "descriptor16x8": desc_a,
                    "cardNumber": "hBP01-108",
                    "zone": "main",
                    "region": "en",
                    "pass": "pass1",
                    "dayKey": "2026-12-20",
                    "status": "pending",
                },
            ),
            (
                "d2",  # exact duplicate signature
                {
                    "descriptor16x8": desc_a,
                    "cardNumber": "hBP01-108",
                    "zone": "main",
                    "region": "en",
                    "pass": "pass2",
                    "dayKey": "2026-12-20",
                    "status": "pending",
                },
            ),
            (
                "d3",  # invalid descriptor bytes
                {
                    "descriptor16x8": base64.b64encode(b"tiny").decode("ascii"),
                    "cardNumber": "hBP02-077",
                    "zone": "main",
                    "region": "en",
                    "pass": "pass1",
                    "dayKey": "2026-12-20",
                    "status": "pending",
                },
            ),
            (
                "d4",  # next day
                {
                    "descriptor16x8": desc_b,
                    "cardNumber": "hY04-001",
                    "zone": "cheer",
                    "region": "jp",
                    "pass": "pass2",
                    "dayKey": "2026-12-21",
                    "status": "pending",
                },
            ),
        ]

        plan = consolidator.plan_daily_snapshots(pending, prev_snapshot_id="2026-12-19")
        s20 = plan["snapshots"]["2026-12-20"]
        s21 = plan["snapshots"]["2026-12-21"]

        self.assertEqual(s20["prevSnapshotId"], "2026-12-19")
        self.assertEqual(s20["entryCount"], 1)
        self.assertEqual(s20["flaggedCount"], 1)
        self.assertEqual(s20["rejectedCount"], 1)

        self.assertEqual(s21["prevSnapshotId"], "2026-12-20")
        self.assertEqual(s21["entryCount"], 1)

        self.assertEqual(plan["docUpdates"]["d1"]["status"], "consolidated")
        self.assertEqual(plan["docUpdates"]["d2"]["status"], "flagged")
        self.assertEqual(plan["docUpdates"]["d2"]["flagReason"], "duplicate_signature")
        self.assertEqual(plan["docUpdates"]["d3"]["status"], "flagged")
        self.assertEqual(plan["docUpdates"]["d3"]["flagReason"], "unexpected_descriptor_bytes")
        self.assertEqual(plan["docUpdates"]["d4"]["status"], "consolidated")


if __name__ == "__main__":
    unittest.main()
