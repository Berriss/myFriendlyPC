#!/usr/bin/env python3
"""Synthetic unit and acceptance tests (G1-1..G1-5) for build_decklog_en_index.py."""

import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import build_decklog_en_index as gen


def build_synthetic_products() -> dict:
    return {
        "hBP01": {"name": {"en": "Booster Pack - Blooming Radiance"}},
        "hBP03": {"name": {"en": "Booster Pack - Elite Spark"}},
        "hBP05": {"name": {"en": "Booster Pack - Enchant Regalia"}},
        "hBP07": {"name": {"en": "Booster Pack - Diva Fever"}},
        "hPR": {"name": {"en": "PR Cards"}},
        "hSD12": {"name": {"en": "Start Deck Oshi Advent"}},
        "hSD13": {"name": {"en": "Start Deck Oshi Justice"}},
        "hYS01": {"name": {"en": "Start Cheer Set"}},
    }


def build_synthetic_catalog(*, include_707411: bool = True) -> list[dict]:
    rows = [
        # Sealed product (must be ignored completely)
        {
            "productId": 635585,
            "editionAbbr": "BP01E",
            "itemCategory": "sealed",
            "cardNumber": "",
            "rarity": "",
            "name": "Blooming Radiance Booster Pack",
            "marketPrice": 4.99,
        },
        # Friendly PC hBP05-074 EN variants
        {
            "productId": 690108,
            "editionAbbr": "HBP05E",
            "itemCategory": "card",
            "cardNumber": "hBP05-074",
            "rarity": "C",
            "name": "Friendly PC (C)",
            "marketPrice": 0.25,
            "imageUrl": "https://example.invalid/690108.jpg",
        },
        {
            "productId": 690109,
            "editionAbbr": "HBP05E",
            "itemCategory": "card",
            "cardNumber": "hBP05-074",
            "rarity": "S",
            "name": "Friendly PC (S)",
            "marketPrice": 4.00,
        },
        {
            "productId": 707388,
            "editionAbbr": "SD012E",
            "itemCategory": "card",
            "cardNumber": "hBP05-074",
            "rarity": "C",
            "name": "Friendly PC (C) (Alternate Art)",
        },
        # Promo duplicate product same edition (G1-4 doubtful promo)
        {
            "productId": 732826,
            "editionAbbr": "hOCGP",
            "itemCategory": "card",
            "cardNumber": "hBP05-074",
            "rarity": "P",
            "name": "Friendly PC (P) Alt",
        },
        {
            "productId": 732829,
            "editionAbbr": "hOCGP",
            "itemCategory": "card",
            "cardNumber": "hBP05-074",
            "rarity": "P",
            "name": "Friendly PC (P) Cup",
        },
        # Green Cheer manage_id=24 (EN) vs Tokino Sora OSR manage_id=24 (JP)
        {
            "productId": 646622,
            "editionAbbr": "S01E",
            "itemCategory": "card",
            "cardNumber": "hY02-001",
            "rarity": "C",
            "name": "Green Cheer",
        },
        {
            "productId": 645577,
            "editionAbbr": "BP01E",
            "itemCategory": "card",
            "cardNumber": "hBP01-002",
            "rarity": "OSR",
            "name": "Tokino Sora (OSR)",
        },
        # Discrepancy: Sakura Miko promo listed under HBP03E instead of hOCGP
        {
            "productId": 671616,
            "editionAbbr": "HBP03E",
            "itemCategory": "card",
            "cardNumber": "hBP03-030",
            "rarity": "P",
            "name": "Sakura Miko (P)",
        },
        # Discrepancy: Nanashi Mumei promo has rarity C in hOCGP instead of P
        {
            "productId": 671673,
            "editionAbbr": "hOCGP",
            "itemCategory": "card",
            "cardNumber": "hBP01-015",
            "rarity": "C",
            "name": "Nanashi Mumei (P)",
        },
        # Unique promo match
        {
            "productId": 647308,
            "editionAbbr": "hOCGP",
            "itemCategory": "card",
            "cardNumber": "hBP01-048",
            "rarity": "P",
            "name": "Kazama Iroha (P)",
        },
        # Unknown catalog edition abbreviation
        {
            "productId": 999901,
            "editionAbbr": "MYSTERY_E",
            "itemCategory": "card",
            "cardNumber": "hBP01-099",
            "rarity": "C",
            "name": "Unknown Set Card",
        },
    ]
    if include_707411:
        rows.append(
            {
                "productId": 707411,
                "editionAbbr": "SD013E",
                "itemCategory": "card",
                "cardNumber": "hBP05-074",
                "rarity": "C",
                "name": "Friendly PC (C) (Alternate Art)",
            }
        )
    return rows


def build_synthetic_cards(*, with_collision: bool = False) -> dict:
    cards = {
        "hBP05-074": {
            "card_number": "hBP05-074",
            "illustrations": [
                {
                    "card_number": "hBP05-074",
                    "manage_id": {"en": [1231]},
                    "rarity": "C",
                    "products": {"en": ["hBP05"]},
                    "img_path": {"en": "hBP05/EN_hBP05-074_C.webp"},
                    "similarity_index": 1,
                    "tcgplayer_product_ids": [690108],
                },
                {
                    "card_number": "hBP05-074",
                    "manage_id": {"en": [1354]},
                    "rarity": "S",
                    "products": {"en": ["hBP05"]},
                    "img_path": {"en": "hBP05/EN_hBP05-074_S.webp"},
                    "similarity_index": 1,
                    "tcgplayer_product_ids": [690109],
                },
                {
                    "card_number": "hBP05-074",
                    "manage_id": {"jp": [1768], "en": [1702]},
                    "rarity": "C",
                    "products": {"jp": ["hSD12", "hSD13"], "en": ["hSD12", "hSD13"]},
                    "img_path": {"en": "hSD12/EN_hBP05-074_C_02.webp"},
                    "similarity_index": 3,
                    "tcgplayer_product_ids": [707388],
                },
                {
                    "card_number": "hBP05-074",
                    "manage_id": {"en": [1950]},
                    "rarity": "P",
                    "products": {"en": ["hPR"]},
                    "img_path": {"en": "hPR/EN_hBP05-074_P.webp"},
                    "similarity_index": 6,
                    "tcgplayer_product_ids": [732829],
                },
            ],
        },
        "hY02-001": {
            "card_number": "hY02-001",
            "illustrations": [
                {
                    "card_number": "hY02-001",
                    "manage_id": {"jp": [169], "en": [24]},
                    "rarity": "C",
                    "products": {"en": ["hYS01"]},
                    "img_path": {"en": "COMMON/EN_hY02-001_C.webp"},
                    "similarity_index": 1,
                    "tcgplayer_product_ids": [646622],
                }
            ],
        },
        "hBP01-002": {
            "card_number": "hBP01-002",
            "illustrations": [
                {
                    # Notice JP manage_id=24 MUST NOT collide with EN manage_id=24 Cheer
                    "card_number": "hBP01-002",
                    "manage_id": {"jp": [24], "en": [32]},
                    "rarity": "OSR",
                    "products": {"en": ["hBP01"]},
                    "img_path": {"en": "hBP01/EN_hBP01-002_OSR.webp"},
                    "similarity_index": 1,
                    "tcgplayer_product_ids": [645577],
                },
                {
                    # Pure JP-only illustration (must be excluded from EN entries and counted)
                    "card_number": "hBP01-002",
                    "manage_id": {"jp": [999]},
                    "rarity": "OUR",
                    "products": {"jp": ["hBP01"]},
                    "img_path": {"jp": "hBP01/hBP01-002_OUR.webp"},
                    "similarity_index": 2,
                },
            ],
        },
        "hBP01-048": {
            "card_number": "hBP01-048",
            "illustrations": [
                {
                    "card_number": "hBP01-048",
                    "manage_id": {"en": [280]},
                    "rarity": "P",
                    "products": {"en": ["hPR"]},
                    "img_path": {"en": "hPR/EN_hBP01-048_P.webp"},
                    "similarity_index": 1,
                    "tcgplayer_product_ids": [647308],
                }
            ],
        },
        "hBP03-030": {
            "card_number": "hBP03-030",
            "illustrations": [
                {
                    "card_number": "hBP03-030",
                    "manage_id": {"en": [1121]},
                    "rarity": "P",
                    "products": {"en": ["hPR"]},
                    "img_path": {"en": "hPR/EN_hBP03-030_P.webp"},
                    "similarity_index": 5,
                    "tcgplayer_product_ids": [671616],
                }
            ],
        },
        "hBP01-015": {
            "card_number": "hBP01-015",
            "illustrations": [
                {
                    "card_number": "hBP01-015",
                    "manage_id": {"en": [1106]},
                    "rarity": "P",
                    "products": {"en": ["hPR"]},
                    "img_path": {"en": "hPR/EN_hBP01-015_P.webp"},
                    "similarity_index": 1,
                    "tcgplayer_product_ids": [671673],
                }
            ],
        },
        "hBP07-100": {
            "card_number": "hBP07-100",
            "illustrations": [
                {
                    "card_number": "hBP07-100",
                    "manage_id": {"en": [2283]},
                    "rarity": "P",
                    "products": {"en": ["hPR"]},
                    "img_path": {"en": "hPR/EN_hBP07-100_P.webp"},
                    "similarity_index": 2,
                    "tcgplayer_product_ids": [737919],
                }
            ],
        },
        "hUNK-001": {
            "card_number": "hUNK-001",
            "illustrations": [
                {
                    "card_number": "hUNK-001",
                    "manage_id": {"en": [4001]},
                    "rarity": "C",
                    "products": {"en": ["hFUTURE99"]},
                    "img_path": {"en": "hFUTURE99/EN_hUNK-001_C.webp"},
                    "similarity_index": 1,
                    "tcgplayer_product_ids": [888001],
                }
            ],
        },
    }

    if with_collision:
        # Duplicate manage_id=1231 on a different cardNumber + duplicate exact composite key on hBP05-074:1231
        cards["hBP05-074"]["illustrations"].append(
            {
                "card_number": "hBP05-074",
                "manage_id": {"en": [1231]},
                "rarity": "P",
                "products": {"en": ["hPR"]},
                "img_path": {"en": "hPR/EN_hBP05-074_P_COLLIDE.webp"},
                "similarity_index": 9,
                "tcgplayer_product_ids": [732826],
            }
        )
        cards["hBP01-099"] = {
            "card_number": "hBP01-099",
            "illustrations": [
                {
                    "card_number": "hBP01-099",
                    "manage_id": {"en": [280]},
                    "rarity": "C",
                    "products": {"en": ["hBP01"]},
                    "img_path": {"en": "hBP01/EN_hBP01-099_C.webp"},
                    "similarity_index": 1,
                    "tcgplayer_product_ids": [999901],
                }
            ],
        }
    return cards


class TestDeckLogEnIndexGenerator(unittest.TestCase):
    def test_edition_normalization_table(self) -> None:
        products = build_synthetic_products()
        self.assertEqual(gen.normalize_catalog_edition("BP01E", set(products))[0], "hBP01")
        self.assertEqual(gen.normalize_catalog_edition("SD012E", set(products))[0], "hSD12")
        self.assertEqual(gen.normalize_catalog_edition("S01E", set(products))[0], "hYS01")
        self.assertEqual(gen.normalize_catalog_edition("hOCGP", set(products))[0], "hPR")
        self.assertEqual(gen.normalize_catalog_edition("hSD13", set(products)), ("hSD13", "direct_canonical"))
        self.assertEqual(gen.normalize_catalog_edition("UNKNOWN_X", set(products)), (None, "unknown"))

    def test_g1_1_reproducible_determinism_and_no_forbidden_fields(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            cards_p = root / "cards.json"
            prods_p = root / "products.json"
            cat_p = root / "catalog.json"
            out1_p = root / "out1.json"
            out2_p = root / "out2.json"

            cards_p.write_text(json.dumps(build_synthetic_cards()), encoding="utf-8")
            prods_p.write_text(json.dumps(build_synthetic_products()), encoding="utf-8")
            cat_p.write_text(json.dumps(build_synthetic_catalog()), encoding="utf-8")

            gen.main(["--cards", str(cards_p), "--products", str(prods_p), "--catalog", str(cat_p), "--output", str(out1_p)])
            gen.main(["--cards", str(cards_p), "--products", str(prods_p), "--catalog", str(cat_p), "--output", str(out2_p)])

            b1 = out1_p.read_bytes()
            b2 = out2_p.read_bytes()
            self.assertEqual(b1, b2)
            self.assertEqual(hashlib.sha256(b1).hexdigest(), hashlib.sha256(b2).hexdigest())

            doc = json.loads(b1.decode("utf-8"))
            self.assertEqual(doc["inputs"]["catalogSealedIgnoredCount"], 1)
            gen.assert_no_forbidden_keys(doc)

    def test_g1_2_friendly_pc_variants_and_available_candidates(self) -> None:
        doc_full = gen.generate_decklog_en_index(
            cards_data=build_synthetic_cards(),
            products_data=build_synthetic_products(),
            catalog_data=build_synthetic_catalog(include_707411=True),
        )
        e_1231 = doc_full["entries"]["8:en:hBP05-074:1231"]
        self.assertEqual(e_1231["classification"], "unique_edition")
        self.assertEqual(e_1231["resolvedProductId"], 690108)
        self.assertEqual(e_1231["basePrinting"]["status"], "already_base")

        e_1354 = doc_full["entries"]["8:en:hBP05-074:1354"]
        self.assertEqual(e_1354["classification"], "unique_edition")
        self.assertEqual(e_1354["resolvedProductId"], 690109)
        self.assertEqual(e_1354["rarity"], "S")
        # Visual similarity_index=1 points to 1231/690108 as unverified candidate because multiple C printings exist
        self.assertFalse(e_1354["basePrinting"]["verified"])
        self.assertEqual(e_1354["basePrinting"]["candidateProductIds"], [690108])

        e_1702 = doc_full["entries"]["8:en:hBP05-074:1702"]
        self.assertEqual(e_1702["classification"], "multi_edition")
        self.assertIsNone(e_1702["resolvedProductId"])
        self.assertEqual(e_1702["possibleEditions"], ["hSD12", "hSD13"])
        self.assertEqual([c["productId"] for c in e_1702["candidateProducts"]], [707388, 707411])
        self.assertEqual(e_1702["editionsWithoutCatalogProduct"], [])

        # Web-style projection where 707411 is absent: 1702 still recognizes both hSD12 & hSD13
        doc_web = gen.generate_decklog_en_index(
            cards_data=build_synthetic_cards(),
            products_data=build_synthetic_products(),
            catalog_data=build_synthetic_catalog(include_707411=False),
        )
        e_1702_web = doc_web["entries"]["8:en:hBP05-074:1702"]
        self.assertEqual(e_1702_web["possibleEditions"], ["hSD12", "hSD13"])
        self.assertEqual([c["productId"] for c in e_1702_web["candidateProducts"]], [707388])
        self.assertEqual(e_1702_web["editionsWithoutCatalogProduct"], ["hSD13"])

    def test_g1_3_manage_id_24_en_cheer_vs_jp_oshi(self) -> None:
        doc = gen.generate_decklog_en_index(
            cards_data=build_synthetic_cards(),
            products_data=build_synthetic_products(),
            catalog_data=build_synthetic_catalog(),
        )
        self.assertEqual(doc["byManageId"]["24"], ["8:en:hY02-001:24"])
        cheer_24 = doc["entries"]["8:en:hY02-001:24"]
        self.assertIsInstance(cheer_24["key"]["manageId"], str)
        self.assertEqual(cheer_24["key"]["manageId"], "24")
        self.assertEqual(cheer_24["resolvedProductId"], 646622)
        self.assertEqual(cheer_24["classification"], "unique_edition")

        oshi_32 = doc["entries"]["8:en:hBP01-002:32"]
        self.assertEqual(oshi_32["resolvedProductId"], 645577)

        # Pure JP manage_id=999 must not enter EN index and must be reported in nonEnExcluded
        self.assertNotIn("999", doc["byManageId"])
        self.assertEqual(doc["diagnostics"]["nonEnExcluded"]["jpOnlyIllustrationsSkipped"], 1)
        self.assertGreaterEqual(doc["diagnostics"]["nonEnExcluded"]["nonEnRegionManageIdsIgnored"]["jp"], 3)

    def test_g1_4_collisions_doubtful_promos_unknown_edition_missing_product(self) -> None:
        doc = gen.generate_decklog_en_index(
            cards_data=build_synthetic_cards(with_collision=True),
            products_data=build_synthetic_products(),
            catalog_data=build_synthetic_catalog(),
        )
        # Collisions: exact key collision on hBP05-074:1231 AND manage_id=280 across hBP01-048 / hBP01-099
        self.assertEqual(doc["entries"]["8:en:hBP05-074:1231"]["classification"], "collision")
        self.assertIsNone(doc["entries"]["8:en:hBP05-074:1231"]["resolvedProductId"])
        self.assertEqual(doc["entries"]["8:en:hBP01-048:280"]["classification"], "collision")
        self.assertEqual(doc["entries"]["8:en:hBP01-099:280"]["classification"], "collision")
        self.assertEqual(doc["stats"]["collisionsCount"], 3)

        # Doubtful promos: multi-product same edition + edition/rarity discrepancies
        promo_1950 = doc["entries"]["8:en:hBP05-074:1950"]
        self.assertEqual(promo_1950["classification"], "multi_product_same_edition")
        self.assertIsNone(promo_1950["resolvedProductId"])
        self.assertEqual([c["productId"] for c in promo_1950["candidateProducts"]], [732826, 732829])

        disc_ed = doc["entries"]["8:en:hBP03-030:1121"]
        self.assertEqual(disc_ed["classification"], "discrepancy")
        self.assertIsNone(disc_ed["resolvedProductId"])

        disc_rar = doc["entries"]["8:en:hBP01-015:1106"]
        self.assertEqual(disc_rar["classification"], "discrepancy")
        self.assertIsNone(disc_rar["resolvedProductId"])

        # Unknown edition in source and catalog
        unk = doc["entries"]["8:en:hUNK-001:4001"]
        self.assertEqual(unk["classification"], "unknown_edition")
        self.assertEqual(unk["unknownEditions"], ["hFUTURE99"])
        self.assertIn("MYSTERY_E", doc["diagnostics"]["unknownCatalogEditions"])

        # Missing product
        miss = doc["entries"]["8:en:hBP07-100:2283"]
        self.assertEqual(miss["classification"], "missing_product")
        self.assertEqual(miss["candidateProducts"], [])
        self.assertEqual(miss["proposedProductIds"], [737919])

    def test_g1_5_does_not_mutate_inputs_and_matches_worker_key_contract(self) -> None:
        cards = build_synthetic_cards()
        products = build_synthetic_products()
        catalog = build_synthetic_catalog()
        before = json.dumps({"cards": cards, "products": products, "catalog": catalog}, sort_keys=True)

        doc = gen.generate_decklog_en_index(cards_data=cards, products_data=products, catalog_data=catalog)
        after = json.dumps({"cards": cards, "products": products, "catalog": catalog}, sort_keys=True)
        self.assertEqual(before, after)

        # Contract fields expected by G2 when resolving normalizeRecipe lines
        for entry in doc["entries"].values():
            self.assertEqual(entry["key"]["gameTitleId"], 8)
            self.assertEqual(entry["key"]["region"], "en")
            self.assertIsInstance(entry["key"]["manageId"], str)
            self.assertIn("possibleEditions", entry)
            self.assertIn("candidateProducts", entry)
            self.assertIn("classification", entry)
            self.assertIn("basePrinting", entry)


if __name__ == "__main__":
    unittest.main()
