import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import build_capture_art_index as builder  # noqa: E402


def make_synthetic_card_jpeg(color: tuple[int, int, int], accent: tuple[int, int, int]) -> bytes:
    im = Image.new("RGB", (200, 280), (240, 240, 240))
    draw = ImageDraw.Draw(im)
    draw.rectangle([20, 40, 180, 130], fill=color)
    draw.ellipse([60, 55, 140, 115], fill=accent)
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=92)
    return buf.getvalue()


class TestBuildCaptureArtIndex(unittest.TestCase):
    def test_format_determinism_excludes_sealed_and_resumes(self):
        img_a = make_synthetic_card_jpeg((30, 120, 220), (250, 210, 80))
        img_b = make_synthetic_card_jpeg((220, 60, 90), (255, 255, 255))
        url_map = {
            "https://example.test/100.jpg": img_a,
            "https://example.test/101.jpg": img_a,  # same art variant
            "https://example.test/102.jpg": img_b,
        }
        catalog = [
            {
                "productId": 100,
                "cardNumber": "hBP01-009",
                "name": "Card A Base",
                "cardType": "Holomem",
                "rarity": "C",
                "editionAbbr": "BP01E",
                "itemCategory": "card",
                "imageUrl": "https://example.test/100.jpg",
                "marketPrice": 1.25,
                "effectText": "Secret text",
            },
            {
                "productId": 101,
                "cardNumber": "hBP01-009",
                "name": "Card A Alt",
                "cardType": "Holomem",
                "rarity": "S",
                "editionAbbr": "BP01E",
                "itemCategory": "card",
                "imageUrl": "https://example.test/101.jpg",
                "marketPrice": 4.5,
            },
            {
                "productId": 102,
                "cardNumber": "hBP01-001",
                "name": "Oshi B",
                "cardType": "Oshi Holomem",
                "rarity": "OSR",
                "editionAbbr": "BP01E",
                "itemCategory": "card",
                "imageUrl": "https://example.test/102.jpg",
            },
            {
                "productId": 999,
                "cardNumber": "",
                "name": "Booster Box",
                "cardType": "",
                "rarity": "",
                "editionAbbr": "BP01E",
                "itemCategory": "sealed",
                "imageUrl": "https://example.test/999.jpg",
            },
        ]

        calls = []

        def fake_fetch(url: str, timeout: float) -> bytes:
            calls.append(url)
            return url_map[url]

        with tempfile.TemporaryDirectory() as tmp:
            cat_path = Path(tmp) / "catalog.json"
            out_path = Path(tmp) / "index.json"
            cat_path.write_text(json.dumps(catalog), encoding="utf-8")

            stats1 = builder.build_index(cat_path, out_path, delay=0.0, fetcher=fake_fetch)
            self.assertEqual(stats1["indexed"], 3)
            self.assertEqual(stats1["fetched"], 3)
            self.assertEqual(stats1["skipped"], 0)
            self.assertEqual(len(calls), 3)

            payload1 = out_path.read_text(encoding="utf-8")
            data = json.loads(payload1)
            self.assertEqual(data["schema"], "hocg-capture-art-index")
            self.assertEqual(data["schemaVersion"], "1.0.0")
            self.assertEqual(data["band"], {"x0": 0.12, "x1": 0.88, "y0": 0.18, "y1": 0.43})
            self.assertEqual(data["count"], 3)
            pids = [e["productId"] for e in data["entries"]]
            self.assertEqual(pids, [100, 101, 102])
            self.assertNotIn(999, pids)

            # Same artwork variant shares artGroup 0
            e100, e101, e102 = data["entries"]
            self.assertEqual(e100["artGroup"], 0)
            self.assertEqual(e101["artGroup"], 0)
            self.assertEqual(e102["zone"], "oshi")

            # No forbidden keys anywhere
            for entry in data["entries"]:
                self.assertEqual(builder.FORBIDDEN_KEYS.intersection(entry.keys()), set())

            # Incremental resume skips already-indexed productIds
            calls.clear()
            stats2 = builder.build_index(cat_path, out_path, delay=0.0, fetcher=fake_fetch)
            self.assertEqual(stats2["fetched"], 0)
            self.assertEqual(stats2["skipped"], 3)
            self.assertEqual(len(calls), 0)
            self.assertEqual(out_path.read_text(encoding="utf-8"), payload1)


if __name__ == "__main__":
    unittest.main()
