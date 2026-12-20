#!/usr/bin/env python3
"""Offline incremental visual-fingerprint index builder for Hololive OCG cards.

Downloads TCGplayer _200w.jpg thumbnails strictly in memory, crops the central
artwork band matching static/js/views/decks/capture-visual-rules.js
(x 12-88%, y 18-43%), encodes a compact 32x16 RGB uint8 descriptor as base64,
and discards every image immediately. No images, URLs, texts or prices are saved.
"""

from __future__ import annotations

import argparse
import base64
import gzip
import io
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Callable

from PIL import Image

SCHEMA = "hocg-capture-art-index"
SCHEMA_VERSION = "1.0.0"
BAND = {"x0": 0.12, "x1": 0.88, "y0": 0.18, "y1": 0.43}
DESC_WIDTH = 32
DESC_HEIGHT = 16
FORBIDDEN_KEYS = {
    "url",
    "imageUrl",
    "name",
    "cleanName",
    "effectText",
    "descriptionText",
    "rawDescription",
    "keywordText",
    "oshiSkill",
    "spOshiSkill",
    "arts1",
    "arts2",
    "marketPrice",
    "foilMarketPrice",
    "lowPrice",
    "midPrice",
    "highPrice",
    "directLowPrice",
    "foilLowPrice",
}


def card_zone(card: dict) -> str:
    ct = card.get("cardType") or ""
    if ct == "Oshi Holomem":
        return "oshi"
    if ct == "Cheer":
        return "cheer"
    return "main"


def compute_art_descriptor_b64(image_bytes: bytes) -> str:
    """Crop the central artwork band and encode 32x16 RGB uint8 as base64."""
    with Image.open(io.BytesIO(image_bytes)) as im:
        rgb = im.convert("RGB")
        w, h = rgb.size
        left = w * BAND["x0"]
        top = h * BAND["y0"]
        right = w * BAND["x1"]
        bottom = h * BAND["y1"]
        crop = rgb.crop((left, top, right, bottom)).resize(
            (DESC_WIDTH, DESC_HEIGHT), Image.BILINEAR
        )
        raw = crop.tobytes()
    if len(raw) != DESC_WIDTH * DESC_HEIGHT * 3:
        raise ValueError(f"Unexpected descriptor length: {len(raw)}")
    return base64.b64encode(raw).decode("ascii")


def _default_fetch(url: str, timeout: float = 10.0, retries: int = 3) -> bytes:
    headers = {"User-Agent": "hocg-capture-art-index-builder/1.0 (local offline tool)"}
    last_err: Exception | None = None
    for attempt in range(retries):
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as err:
            last_err = err
            if err.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                time.sleep(1.0 * (2 ** attempt))
                continue
            raise
        except Exception as err:  # noqa: BLE001
            last_err = err
            if attempt < retries - 1:
                time.sleep(0.5 * (2 ** attempt))
                continue
            raise
    assert last_err is not None
    raise last_err


def _group_near_identical_variants(entries: list[dict]) -> None:
    """Mark near-identical artwork variants sharing the same cardNumber."""
    by_number: dict[str, list[dict]] = {}
    for entry in entries:
        cn = entry.get("cardNumber") or ""
        if cn:
            by_number.setdefault(cn, []).append(entry)

    for group in by_number.values():
        if len(group) < 2:
            group[0]["artGroup"] = 0
            continue
        decoded = [base64.b64decode(e["d"]) for e in group]
        representatives: list[bytes] = []
        for entry, raw in zip(group, decoded):
            assigned = None
            for g_idx, rep in enumerate(representatives):
                # Mean absolute RGB channel difference in [0, 1]
                diff = sum(abs(a - b) for a, b in zip(raw, rep)) / (len(raw) * 255.0)
                if diff <= 0.035:
                    assigned = g_idx
                    break
            if assigned is None:
                assigned = len(representatives)
                representatives.append(raw)
            entry["artGroup"] = assigned


def _assert_no_forbidden_keys(entries: list[dict]) -> None:
    for entry in entries:
        bad = FORBIDDEN_KEYS.intersection(entry.keys())
        if bad:
            raise ValueError(f"Forbidden keys in entry {entry.get('productId')}: {sorted(bad)}")


def build_index(
    catalog_path: Path,
    output_path: Path,
    *,
    force: bool = False,
    delay: float = 0.05,
    timeout: float = 10.0,
    limit: int | None = None,
    checkpoint_every: int = 100,
    fetcher: Callable[[str, float], bytes] | None = None,
) -> dict:
    raw_catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    cards = [
        c
        for c in raw_catalog
        if c.get("itemCategory") == "card" and c.get("productId") and c.get("imageUrl")
    ]
    cards.sort(key=lambda c: int(c["productId"]))

    existing_by_pid: dict[int, dict] = {}
    if output_path.exists() and not force:
        prev = json.loads(output_path.read_text(encoding="utf-8"))
        for entry in prev.get("entries", []):
            if isinstance(entry, dict) and entry.get("productId") and entry.get("d"):
                existing_by_pid[int(entry["productId"])] = entry

    fetch_fn = fetcher or (lambda url, to: _default_fetch(url, timeout=to))
    entries_by_pid: dict[int, dict] = dict(existing_by_pid)
    errors: list[dict] = []
    fetched = 0
    skipped = 0

    candidates = cards[:limit] if limit is not None else cards
    total = len(candidates)

    def write_output() -> None:
        ordered = [entries_by_pid[pid] for pid in sorted(entries_by_pid)]
        _group_near_identical_variants(ordered)
        _assert_no_forbidden_keys(ordered)
        payload = {
            "schema": SCHEMA,
            "schemaVersion": SCHEMA_VERSION,
            "band": BAND,
            "width": DESC_WIDTH,
            "height": DESC_HEIGHT,
            "encoding": "rgb-uint8-base64",
            "count": len(ordered),
            "entries": ordered,
        }
        output_path.parent.mkdir(parents=True, exist_ok=True)
        serialized = json.dumps(payload, separators=(",", ":"), sort_keys=True)
        output_path.write_text(serialized, encoding="utf-8")

    for idx, card in enumerate(candidates, start=1):
        pid = int(card["productId"])
        if pid in existing_by_pid:
            skipped += 1
            continue
        url = str(card["imageUrl"]).strip()
        try:
            img_bytes = fetch_fn(url, timeout)
            desc_b64 = compute_art_descriptor_b64(img_bytes)
            entries_by_pid[pid] = {
                "productId": pid,
                "cardNumber": str(card.get("cardNumber") or "").strip(),
                "cardType": str(card.get("cardType") or "").strip(),
                "rarity": str(card.get("rarity") or "").strip(),
                "editionAbbr": str(card.get("editionAbbr") or "").strip(),
                "zone": card_zone(card),
                "d": desc_b64,
            }
            fetched += 1
        except Exception as err:  # noqa: BLE001
            errors.append({"productId": pid, "cardNumber": card.get("cardNumber"), "error": str(err)})

        if delay > 0 and idx < total:
            time.sleep(delay)

        if fetched > 0 and fetched % checkpoint_every == 0:
            write_output()
            print(
                f"[capture-art-index] progress {idx}/{total} | fetched={fetched} skipped={skipped} errors={len(errors)}",
                flush=True,
            )

    write_output()
    raw_bytes = output_path.read_bytes()
    gz_bytes = gzip.compress(raw_bytes)
    stats = {
        "totalCards": total,
        "indexed": len(entries_by_pid),
        "fetched": fetched,
        "skipped": skipped,
        "errors": len(errors),
        "rawBytes": len(raw_bytes),
        "gzipBytes": len(gz_bytes),
        "errorSample": errors[:10],
    }
    print(json.dumps(stats, indent=2), flush=True)
    return stats


def main() -> int:
    parser = argparse.ArgumentParser(description="Build offline Hololive OCG visual fingerprint index.")
    parser.add_argument("--catalog", type=Path, default=Path("resources/cards_cleaned.json"))
    parser.add_argument("--output", type=Path, default=Path("static/data/capture_art_index.json"))
    parser.add_argument("--force", action="store_true", help="Re-download all entries even if already indexed.")
    parser.add_argument("--delay", type=float, default=0.05, help="Polite delay between downloads (seconds).")
    parser.add_argument("--timeout", type=float, default=10.0, help="HTTP timeout per thumbnail (seconds).")
    parser.add_argument("--limit", type=int, default=None, help="Optional cap on cards to process.")
    parser.add_argument("--checkpoint-every", type=int, default=100, help="Flush output every N new entries.")
    args = parser.parse_args()
    build_index(
        args.catalog,
        args.output,
        force=args.force,
        delay=args.delay,
        timeout=args.timeout,
        limit=args.limit,
        checkpoint_every=args.checkpoint_every,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
