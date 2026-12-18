#!/usr/bin/env python3
"""Unit tests for fetch_decklog.py backward compatibility + G4 lines contract."""

from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import fetch_decklog as fd


class TestFetchDeckLog(unittest.TestCase):
    def test_parse_decklog_payload_preserves_legacy_cards_and_distinct_printings(self) -> None:
        payload = {
            "title": "Iroha Control",
            "game_title_id": 8,
            "p_list": [
                {
                    "card_number": "hBP06-003",
                    "manage_id": 1449,
                    "rare": "OSR",
                    "img": "hBP06/EN_hBP06-003_OSR.webp",
                    "num": 1,
                }
            ],
            "list": [
                {
                    "card_number": "hBP05-074",
                    "manage_id": 1231,
                    "rare": "C",
                    "img": "hBP05/EN_hBP05-074_C.webp",
                    "num": 1,
                    "name": "Friendly PC",
                },
                {
                    "card_number": "hBP05-074",
                    "manage_id": 1702,
                    "rare": "C",
                    "img": "hSD12/EN_hBP05-074_C_02.webp",
                    "num": 1,
                    "name": "Friendly PC",
                },
                {
                    "card_number": "hBP05-074",
                    "manage_id": 1354,
                    "rare": "S",
                    "img": "hBP05/EN_hBP05-074_S.webp",
                    "num": 1,
                    "name": "Friendly PC",
                },
            ],
            "sub_list": [
                {
                    "card_number": "hY02-001",
                    "manage_id": 24,
                    "rare": "C",
                    "img": "COMMON/EN_hY02-001_C.webp",
                    "num": 20,
                    "name": "Green Cheer",
                }
            ],
        }

        parsed = fd.parse_decklog_payload(payload, "3WACT", "en")
        self.assertEqual(parsed["code"], "3WACT")
        self.assertEqual(parsed["region"], "en")
        self.assertEqual(parsed["title"], "Iroha Control")
        self.assertEqual(parsed["gameTitleId"], 8)
        self.assertEqual(parsed["oshiCardNumber"], "hBP06-003")

        # Legacy merged cards preserved for preset-editor.js
        self.assertEqual(len(parsed["cards"]), 2)
        self.assertEqual(parsed["cards"][0]["quantity"], 3)

        # Ordered unmerged lines preserved for G2/G3 with manage_id as string
        self.assertEqual(len(parsed["lines"]), 5)
        self.assertEqual([ln["zone"] for ln in parsed["lines"]], ["oshi", "main", "main", "main", "cheer"])
        self.assertEqual([ln["manage_id"] for ln in parsed["lines"]], ["1449", "1231", "1702", "1354", "24"])
        for ln in parsed["lines"]:
            self.assertIsInstance(ln["manage_id"], str)


if __name__ == "__main__":
    unittest.main()
