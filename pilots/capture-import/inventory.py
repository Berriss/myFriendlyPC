"""Inventory existing metadata, never downloads or processes illustrations."""
import argparse
import collections
import hashlib
import json
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[2]
CONTROL = ("hBP02-077", "hSD01-016", "hBP01-108")


def zone(card_type):
    return {"oshi_holomem": "oshi", "cheer": "cheer", "Oshi Holomem": "oshi",
            "Cheer": "cheer"}.get(str(card_type), "main")


def official_path(path, region):
    return isinstance(path, str) and bool(path) and not path.startswith("proxies/") and (
        (region == "en") == Path(path).name.startswith("EN_")
    )


def inventory(source):
    catalog_file = ROOT / "static/data/cards_cleaned.json"
    index_file = ROOT / "static/data/decklog_en_index.json"
    catalog = json.loads(catalog_file.read_bytes())
    index = json.loads(index_file.read_bytes())
    cards = {c["productId"]: c for c in catalog}
    counts = collections.defaultdict(collections.Counter)
    distinct = collections.defaultdict(lambda: collections.defaultdict(set))
    for card in catalog:
        if card.get("itemCategory") != "card":
            continue
        key = ("catalog", zone(card.get("cardType")))
        counts[key]["products"] += 1
        distinct[key]["cardNumbers"].add(card.get("cardNumber"))
        if card.get("imageUrl"):
            counts[key]["productsWithUrl"] += 1
            distinct[key]["imageHosts"].add(urlparse(card["imageUrl"]).hostname)
    for e in index["entries"].values():
        number = e["key"]["cardNumber"]
        pid = e["resolvedProductId"]
        kind = zone(cards[pid].get("cardType")) if pid in cards else zone(source.get(number, {}).get("card_type")) if number in source else "unknown"
        key = ("enIndex", kind)
        counts[key]["printingKeys"] += 1
        counts[key]["resolvedProducts"] += int(pid in cards)
        distinct[key]["artGroupHypotheses"].add(e["art"]["artGroupKey"])
        distinct[key]["cardNumbers"].add(number)
        if official_path(e["art"].get("ref"), "en"):
            distinct[key]["officialImagePaths"].add(e["art"]["ref"])
    control = {}
    for number, card in source.items():
        kind = zone(card.get("card_type"))
        for illustration in card.get("illustrations", []):
            for region in ("jp", "en"):
                path = illustration.get("img_path", {}).get(region)
                manage_ids = illustration.get("manage_id", {}).get(region, [])
                if not official_path(path, region) or not manage_ids:
                    continue
                key = (region, kind)
                counts[key]["illustrationRows"] += 1
                distinct[key]["cardNumbers"].add(number)
                distinct[key]["officialImagePaths"].add(path)
                distinct[key]["artGroupHypotheses"].add((number, illustration.get("similarity_index")))
                distinct[key]["manageIds"].update(manage_ids)
                if number in CONTROL:
                    control.setdefault(number, {}).setdefault(region, []).append({
                        "path": path, "rarity": illustration.get("rarity"),
                        "artGroupHypothesis": illustration.get("similarity_index"),
                        "manageIds": manage_ids,
                        "catalogCandidateIds": illustration.get("tcgplayer_product_ids") or [],
                        "jpEquivalenceVerified": False if region == "jp" else None,
                    })
    report = {}
    for key in sorted(set(counts) | set(distinct)):
        report["/".join(key)] = {
            **counts[key], **{name: sorted(values) if name == "imageHosts" else len(values)
                              for name, values in distinct[key].items()},
        }
    return {
        "catalogRecords": len(catalog), "sourceCards": len(source),
        "catalogSHA256": hashlib.sha256(catalog_file.read_bytes()).hexdigest(),
        "indexSHA256": hashlib.sha256(index_file.read_bytes()).hexdigest(),
        "coverage": report, "controls": control,
        "verifiedVisualReferences": 0, "verifiedJpEquivalences": 0,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, help="Optional local Qrimpuff metadata JSON; no downloading.")
    args = parser.parse_args()
    source = json.loads(args.source.read_bytes()) if args.source else {}
    result = inventory(source)
    if args.source:
        result["sourceSHA256"] = hashlib.sha256(args.source.read_bytes()).hexdigest()
    print(json.dumps(result, ensure_ascii=False, indent=2))
