#!/usr/bin/env python3
"""
Idempotently load validated HoloArchive presets JSON into local SQLite (resources/hololive_ocg.db).

Usage:
  python3 scripts/load_deck_presets_sqlite.py --input resources/.holoarchive_work/white_presets.json --dry-run
  python3 scripts/load_deck_presets_sqlite.py --input resources/.holoarchive_work/white_presets.json
"""

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = ROOT / "resources" / "hololive_ocg.db"


def load_presets(input_path: Path, db_path: Path, dry_run: bool = False) -> dict:
    data = json.loads(input_path.read_text(encoding="utf-8"))
    presets = data.get("presets") or []
    if not presets:
        raise ValueError(f"No presets found in {input_path}")
    if not db_path.is_file():
        raise FileNotFoundError(f"SQLite database not found: {db_path}")

    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON;")

        # Validate that every referenced productId exists in SQLite `cards`
        existing_pids = {
            int(r[0]) for r in conn.execute("SELECT product_id FROM cards").fetchall()
        }
        missing = []
        for p in presets:
            oshi_pid = int(p["oshiProductId"])
            if oshi_pid not in existing_pids:
                missing.append((p["name"], "oshi", oshi_pid))
            for c in p["cards"]:
                if int(c["productId"]) not in existing_pids:
                    missing.append((p["name"], c["cardNumber"], int(c["productId"])))
            for r in p.get("replacementOptions") or []:
                if int(r["productId"]) not in existing_pids:
                    missing.append((p["name"], f"tech:{r['cardNumber']}", int(r["productId"])))
        if missing:
            raise ValueError(f"Referenced productIds missing from SQLite cards table: {missing[:10]}")

        inserted = 0
        updated = 0
        now = datetime.now(timezone.utc).isoformat()

        if dry_run:
            for p in presets:
                row = conn.execute(
                    "SELECT id FROM deck_presets WHERE name = ? LIMIT 1",
                    (p["name"],),
                ).fetchone()
                if row:
                    updated += 1
                else:
                    inserted += 1
            return {
                "dryRun": True,
                "total": len(presets),
                "wouldInsert": inserted,
                "wouldUpdate": updated,
            }

        with conn:
            for p in presets:
                rep_json = json.dumps(
                    [
                        {
                            "productId": int(r["productId"]),
                            "cardNumber": str(r["cardNumber"]),
                            "note": str(r["note"]),
                        }
                        for r in (p.get("replacementOptions") or [])
                    ],
                    ensure_ascii=False,
                )
                mf_json = json.dumps(p.get("mulliganFirst") or [], ensure_ascii=False)
                ms_json = json.dumps(p.get("mulliganSecond") or [], ensure_ascii=False)

                existing = conn.execute(
                    "SELECT id, created_at FROM deck_presets WHERE name = ? LIMIT 1",
                    (p["name"],),
                ).fetchone()

                if existing:
                    preset_id = int(existing["id"])
                    conn.execute(
                        """
                        UPDATE deck_presets SET
                            preset_type = ?,
                            tier = ?,
                            difficulty = ?,
                            playstyle = ?,
                            oshi_product_id = ?,
                            oshi_card_number = ?,
                            decklog_code = ?,
                            decklog_region = ?,
                            summary = ?,
                            mulligan = ?,
                            gameplan = ?,
                            upgrades = ?,
                            replacement_options_json = ?,
                            mulligan_first_json = ?,
                            mulligan_second_json = ?,
                            updated_at = ?
                        WHERE id = ?
                        """,
                        (
                            p["presetType"],
                            p["tier"],
                            p["difficulty"],
                            p["playstyle"],
                            int(p["oshiProductId"]),
                            p["oshiCardNumber"],
                            p.get("decklogCode") or "",
                            p.get("decklogRegion") or "en",
                            p["summary"],
                            p.get("mulligan") or "",
                            p["gameplan"],
                            p.get("upgrades") or "",
                            rep_json,
                            mf_json,
                            ms_json,
                            now,
                            preset_id,
                        ),
                    )
                    updated += 1
                else:
                    cur = conn.execute(
                        """
                        INSERT INTO deck_presets (
                            name, preset_type, tier, difficulty, playstyle,
                            oshi_product_id, oshi_card_number, decklog_code, decklog_region,
                            summary, mulligan, gameplan, upgrades,
                            replacement_options_json, mulligan_first_json, mulligan_second_json,
                            created_at, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            p["name"],
                            p["presetType"],
                            p["tier"],
                            p["difficulty"],
                            p["playstyle"],
                            int(p["oshiProductId"]),
                            p["oshiCardNumber"],
                            p.get("decklogCode") or "",
                            p.get("decklogRegion") or "en",
                            p["summary"],
                            p.get("mulligan") or "",
                            p["gameplan"],
                            p.get("upgrades") or "",
                            rep_json,
                            mf_json,
                            ms_json,
                            now,
                            now,
                        ),
                    )
                    preset_id = int(cur.lastrowid)
                    inserted += 1

                conn.execute(
                    "DELETE FROM deck_preset_cards WHERE preset_id = ?",
                    (preset_id,),
                )
                conn.executemany(
                    """
                    INSERT INTO deck_preset_cards (preset_id, product_id, card_number, zone, quantity)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    [
                        (
                            preset_id,
                            int(c["productId"]),
                            str(c["cardNumber"]),
                            str(c["zone"]),
                            int(c["quantity"]),
                        )
                        for c in p["cards"]
                    ],
                )

        return {
            "dryRun": False,
            "total": len(presets),
            "inserted": inserted,
            "updated": updated,
        }
    finally:
        conn.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Load HoloArchive presets JSON into local SQLite")
    parser.add_argument("--input", required=True, help="Path to <color>_presets.json")
    parser.add_argument("--db", default=str(DEFAULT_DB), help="Path to hololive_ocg.db")
    parser.add_argument("--dry-run", action="store_true", help="Validate without modifying DB")
    args = parser.parse_args()

    res = load_presets(Path(args.input), Path(args.db), dry_run=args.dry_run)
    print(json.dumps(res, ensure_ascii=False))


if __name__ == "__main__":
    main()
