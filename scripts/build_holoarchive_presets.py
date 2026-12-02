#!/usr/bin/env python3
"""
Validate and build final deck presets & Markdown report from HoloArchive extracted + matched data.

Usage:
  python3 scripts/build_holoarchive_presets.py --color white
"""

import argparse
from collections import defaultdict
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
CARDS_JSON = ROOT / "resources" / "cards_cleaned.json"
WORK_ROOT = ROOT / "resources" / ".holoarchive_work"

PARALLEL_RARITIES = {"SEC", "OUR", "UR", "SR", "S", "SY", "HR"}
VALID_TIERS = {"S", "A", "B", "C", "Fun", "Trial"}
VALID_DIFFICULTIES = {"Principiante", "Intermedio", "Avanzado"}


def choose_base_card_map(cards: list[dict]) -> dict[str, dict]:
    by_cn: dict[str, list[dict]] = {}
    for c in cards:
        cn = str(c.get("cardNumber") or "").strip().upper()
        if cn:
            by_cn.setdefault(cn, []).append(c)

    base_map: dict[str, dict] = {}
    for cn, group in by_cn.items():
        group_sorted = sorted(
            group,
            key=lambda c: (
                1 if str(c.get("rarity") or "").strip() in PARALLEL_RARITIES else 0,
                1 if str(c.get("rarity") or "").strip() == "P" else 0,
                int(c["productId"]),
            ),
        )
        base_map[cn] = group_sorted[0]
    return base_map


def is_unlimited_debut_holomem(card: dict) -> bool:
    if card.get("cardType") not in ("Holomem", "Buzz Holomem"):
        return False
    if str(card.get("bloomLevel") or "").strip().lower() != "debut":
        return False
    return "you may include any number" in str(card.get("effectText") or "").lower()


def validate_preset(preset: dict, by_pid: dict[int, dict]) -> list[str]:
    errors: list[str] = []

    name = str(preset.get("name") or "")
    if not (1 <= len(name) <= 120):
        errors.append(f"name length {len(name)} out of 1..120")
    if not name.endswith(" [Chocolat]"):
        errors.append(f"name does not end with ' [Chocolat]': {name!r}")

    if preset.get("presetType") != "recommended":
        errors.append(f"presetType must be 'recommended', got {preset.get('presetType')!r}")
    if preset.get("tier") not in VALID_TIERS:
        errors.append(f"invalid tier: {preset.get('tier')!r}")
    if preset.get("difficulty") not in VALID_DIFFICULTIES:
        errors.append(f"invalid difficulty: {preset.get('difficulty')!r}")

    playstyle = str(preset.get("playstyle") or "")
    summary = str(preset.get("summary") or "")
    mulligan = str(preset.get("mulligan") or "")
    gameplan = str(preset.get("gameplan") or "")
    upgrades = str(preset.get("upgrades") or "")

    if len(playstyle) > 60:
        errors.append(f"playstyle length {len(playstyle)} > 60")
    if not (1 <= len(summary) <= 400):
        errors.append(f"summary length {len(summary)} out of 1..400")
    if len(mulligan) > 800:
        errors.append(f"mulligan length {len(mulligan)} > 800")
    if not (1 <= len(gameplan) <= 2000):
        errors.append(f"gameplan length {len(gameplan)} out of 1..2000")
    if len(upgrades) > 1000:
        errors.append(f"upgrades length {len(upgrades)} > 1000")
    if preset.get("mulliganFirst") != [] or preset.get("mulliganSecond") != []:
        errors.append("mulliganFirst and mulliganSecond must be []")

    oshi_pid = int(preset.get("oshiProductId") or 0)
    oshi_cn = str(preset.get("oshiCardNumber") or "")
    oshi_card = by_pid.get(oshi_pid)
    if not oshi_card:
        errors.append(f"missing oshi productId {oshi_pid}")
    else:
        if oshi_card.get("cardType") != "Oshi Holomem":
            errors.append(f"oshi {oshi_pid} cardType={oshi_card.get('cardType')!r}")
        if oshi_card.get("cardNumber") != oshi_cn:
            errors.append(f"oshi cardNumber mismatch: {oshi_cn!r} vs {oshi_card.get('cardNumber')!r}")

    cards = preset.get("cards") or []
    if not (1 <= len(cards) <= 100):
        errors.append(f"cards count {len(cards)} out of 1..100")

    main_sum = 0
    cheer_sum = 0
    by_cn_qty: dict[str, int] = defaultdict(int)
    by_cn_card: dict[str, dict] = {}
    seen_card_keys: set[tuple[int, str]] = set()

    for entry in cards:
        pid = int(entry.get("productId") or 0)
        cn = str(entry.get("cardNumber") or "")
        zone = str(entry.get("zone") or "")
        qty = int(entry.get("quantity") or 0)
        cobj = by_pid.get(pid)
        if not cobj:
            errors.append(f"card pid {pid} not in catalog")
            continue
        if cobj.get("cardNumber") != cn:
            errors.append(f"card {pid} cardNumber mismatch {cn!r} != {cobj.get('cardNumber')!r}")
        max_q = 20 if zone == "cheer" else 50
        if qty < 1 or qty > max_q:
            errors.append(f"card {cn} invalid qty {qty} for zone {zone}")
        if (pid, zone) in seen_card_keys:
            errors.append(f"duplicate (productId, zone) row {(pid, zone)}")
        seen_card_keys.add((pid, zone))

        if zone == "main":
            if cobj.get("cardType") not in ("Holomem", "Buzz Holomem", "Support"):
                errors.append(f"main card {cn} invalid cardType {cobj.get('cardType')!r}")
            main_sum += qty
            by_cn_qty[cn] += qty
            by_cn_card[cn] = cobj
        elif zone == "cheer":
            if cobj.get("cardType") != "Cheer":
                errors.append(f"cheer card {cn} invalid cardType {cobj.get('cardType')!r}")
            cheer_sum += qty
        else:
            errors.append(f"invalid card zone {zone!r}")

    if main_sum != 50:
        errors.append(f"main sum {main_sum} != 50")
    if cheer_sum != 20:
        errors.append(f"cheer sum {cheer_sum} != 20")

    for cn, total_q in by_cn_qty.items():
        if total_q > 4 and not is_unlimited_debut_holomem(by_cn_card[cn]):
            errors.append(f"4-copy rule violation: {cn} {by_cn_card[cn].get('name')} x{total_q}")

    rep_opts = preset.get("replacementOptions") or []
    if len(rep_opts) > 30:
        errors.append(f"replacementOptions count {len(rep_opts)} > 30")
    for idx, opt in enumerate(rep_opts):
        pid = int(opt.get("productId") or 0)
        cn = str(opt.get("cardNumber") or "")
        note = str(opt.get("note") or "")
        cobj = by_pid.get(pid)
        if not cobj:
            errors.append(f"rep[{idx}] pid {pid} not in catalog")
        elif cobj.get("cardNumber") != cn:
            errors.append(f"rep[{idx}] cardNumber mismatch {cn!r} != {cobj.get('cardNumber')!r}")
        if len(cn) > 40:
            errors.append(f"rep[{idx}] cardNumber length > 40")
        if not (1 <= len(note) <= 400):
            errors.append(f"rep[{idx}] note length {len(note)} out of 1..400")

    return errors


def build_color(color: str) -> None:
    work_dir = WORK_ROOT / color
    manifest = json.loads((work_dir / "manifest.json").read_text(encoding="utf-8"))
    matched = json.loads((work_dir / "matched.json").read_text(encoding="utf-8"))
    copy_es = json.loads((work_dir / "copy_es.json").read_text(encoding="utf-8"))

    all_cards = [
        c for c in json.loads(CARDS_JSON.read_text(encoding="utf-8")) if c.get("itemCategory") == "card"
    ]
    by_pid = {int(c["productId"]): c for c in all_cards}
    base_map = choose_base_card_map(all_cards)

    man_by_slug = {d["slug"]: d for d in manifest["decks"]}

    ready_presets: list[dict] = []
    omitted_techs_report: list[dict] = []
    pending_decks: list[dict] = []
    all_errors: list[str] = []

    for mdeck in matched["decks"]:
        slug = mdeck["slug"]
        man = man_by_slug[slug]
        copy = copy_es.get(slug, {})

        if mdeck["status"] != "READY":
            pending_techs = [
                it.get("name") or it.get("cardNumber")
                for t in mdeck["techs"]
                for it in t["items"]
                if it.get("status") == "matched"
            ]
            unrel_slots = mdeck.get("unreleased_slots") or []
            flagged_slots = mdeck.get("flagged_slots") or []
            missing_copies = max(0, 71 - sum(mdeck["counts"].values()))
            pending_decks.append(
                {
                    "slug": slug,
                    "name": man["name"],
                    "section": man.get("section_heading") or "",
                    "status": mdeck["status"],
                    "counts": mdeck["counts"],
                    "missingCopiesFor71": missing_copies,
                    "unreleasedSlots": unrel_slots,
                    "flaggedSlots": flagged_slots,
                    "enTechAlternatives": pending_techs,
                    "note": copy.get("pendingNote") or "",
                }
            )
            continue

        # Aggregate main & cheer cards cleanly by canonical base (productId, zone)
        oshi_cards = [c for c in mdeck["cells"] if c["zone"] == "oshi"]
        if len(oshi_cards) != 1:
            all_errors.append(f"[{slug}] expected 1 oshi cell, found {len(oshi_cards)}")
            continue
        oshi_cn = str(oshi_cards[0]["match"]["cardNumber"]).strip().upper()
        oshi_base = base_map[oshi_cn]

        agg: dict[tuple[int, str], tuple[str, int]] = {}
        order_keys: list[tuple[int, str]] = []
        for c in mdeck["cells"]:
            if c["zone"] not in ("main", "cheer"):
                continue
            cn = str(c["match"]["cardNumber"]).strip().upper()
            if c["zone"] == "cheer" and re.match(r"^HY0[1-6]-(?!001$)", cn):
                canonical_cn = f"{cn[:4]}-001"
                if canonical_cn in base_map:
                    cn = canonical_cn
            base_c = base_map[cn]
            pid = int(base_c["productId"])
            key = (pid, c["zone"])
            if key not in agg:
                agg[key] = (str(base_c["cardNumber"]), 0)
                order_keys.append(key)
            agg[key] = (str(base_c["cardNumber"]), agg[key][1] + int(c["quantity"]))

        cards_payload = [
            {
                "productId": pid,
                "cardNumber": agg[(pid, zone)][0],
                "zone": zone,
                "quantity": agg[(pid, zone)][1],
            }
            for (pid, zone) in sorted(order_keys, key=lambda k: (0 if k[1] == "main" else 1))
        ]

        # Build deduplicated replacementOptions (omit unreleased techs & record them)
        rep_opts: list[dict] = []
        seen_rep_cn: set[str] = set()
        tech_notes = copy.get("techNotes") or {}
        deck_omitted: list[str] = []

        for t in mdeck["techs"]:
            t_idx = str(t["index"])
            for img_idx, it in enumerate(t["items"]):
                if it.get("status") != "matched":
                    deck_omitted.append(it.get("label") or t["title"])
                    continue
                cn = str(it.get("cardNumber") or "").strip().upper()
                base_c = base_map.get(cn)
                if not base_c:
                    deck_omitted.append(f"{t['title']} ({cn})")
                    continue
                if str(base_c["cardNumber"]) in seen_rep_cn:
                    continue
                note = str(tech_notes.get(f"{t_idx}.{img_idx}") or tech_notes.get(t_idx) or "").strip()
                if not note:
                    all_errors.append(f"[{slug}] missing Spanish techNote for tech #{t_idx} ({base_c['cardNumber']})")
                    continue
                seen_rep_cn.add(str(base_c["cardNumber"]))
                rep_opts.append(
                    {
                        "productId": int(base_c["productId"]),
                        "cardNumber": str(base_c["cardNumber"]),
                        "note": note,
                    }
                )

        if deck_omitted:
            omitted_techs_report.append(
                {"slug": slug, "name": man["name"], "omitted": deck_omitted}
            )

        preset = {
            "slug": slug,
            "name": copy.get("name") or man["name"],
            "presetType": "recommended",
            "tier": "Trial",
            "difficulty": copy.get("difficulty") or "Intermedio",
            "playstyle": copy.get("playstyle") or "Midrange",
            "oshiProductId": int(oshi_base["productId"]),
            "oshiCardNumber": str(oshi_base["cardNumber"]),
            "decklogCode": "",
            "decklogRegion": "en",
            "summary": copy.get("summary") or "",
            "mulligan": "",
            "mulliganFirst": [],
            "mulliganSecond": [],
            "gameplan": copy.get("gameplan") or "",
            "upgrades": "",
            "replacementOptions": rep_opts[:30],
            "cards": cards_payload,
            "meta": {
                "section": man.get("section_heading") or "",
                "totalDeckCards": sum(c["quantity"] for c in cards_payload) + 1,
                "omittedTechs": deck_omitted,
                "markedOutdatedSet7": bool(man.get("marked_outdated_set7")),
                "outdatedNote": man.get("outdated_note") or "",
                "selectedEnRestriction": bool(man.get("selected_en_restriction")),
            },
        }

        errs = validate_preset(preset, by_pid)
        if errs:
            all_errors.extend([f"[{slug}] {e}" for e in errs])
        else:
            ready_presets.append(preset)

    if all_errors:
        print("VALIDATION ERRORS:")
        for e in all_errors:
            print(" -", e)
        raise SystemExit(1)

    out_presets = WORK_ROOT / f"{color}_presets.json"
    out_presets.write_text(
        json.dumps({"color": color, "presets": ready_presets}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    # Generate Markdown report
    lines = [
        f"# Reporte de Ingesta HoloArchive — `{color.title()} [Chocolat]`",
        "",
        f"- **Mazos extraídos (`Set 7`):** {len(matched['decks'])}",
        f"- **Clasificados `READY` (71/71 en catálogo EN + validación estricta):** {len(ready_presets)}",
        f"- **Clasificados `PENDING_REVIEW` (cartas JP/Set 8+ no liberadas):** {len(pending_decks)}",
        f"- **Archivo de salida:** `{out_presets.relative_to(ROOT)}`",
        "",
        "## Mazos `READY` cargables en SQLite local",
        "",
        "| # | Mazo | Sección | Dificultad | Arquetipo | Cartas (O/M/C) | Techs EN | Techs JP omitidas | Notas |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for idx, p in enumerate(ready_presets, 1):
        m_cnt = sum(c["quantity"] for c in p["cards"] if c["zone"] == "main")
        c_cnt = sum(c["quantity"] for c in p["cards"] if c["zone"] == "cheer")
        om = len(p["meta"]["omittedTechs"])
        notes = []
        if p["meta"]["markedOutdatedSet7"]:
            notes.append(p["meta"]["outdatedNote"] or "Outdated Set 7")
        if p["meta"]["selectedEnRestriction"]:
            notes.append("Priorizada variante EN Restriction")
        lines.append(
            f"| {idx} | {p['name']} | {p['meta']['section']} | {p['difficulty']} | {p['playstyle']} | 1 / {m_cnt} / {c_cnt} | {len(p['replacementOptions'])} | {om} | {'; '.join(notes)} |"
        )

    lines.extend(["", "## Techs JP / Set 8+ omitidas en `replacementOptions`", ""])
    if omitted_techs_report:
        for row in omitted_techs_report:
            items = ", ".join(row["omitted"])
            lines.append(f"- **{row['name']}**: {items}")
    else:
        lines.append("- Ninguna tech omitida.")

    lines.extend(["", "## Mazos `PENDING_REVIEW` (Opción B)", ""])
    if pending_decks:
        for pd in pending_decks:
            cnt = pd["counts"]
            lines.append(f"### {pd['name']} ({pd['section']})")
            lines.append(f"- Conteo resuelto EN: `{cnt['oshi']} Oshi / {cnt['main']} Main / {cnt['cheer']} Cheer` (faltan `{pd['missingCopiesFor71']}` copias para 71).")
            if pd["unreleasedSlots"]:
                lines.append(
                    "- Cartas faltantes no liberadas en catálogo EN: "
                    + ", ".join(
                        f"{u['slot']} (x{u['quantity']} — {u['match'].get('unreleasedLabel', 'JP/Set 8+')})"
                        for u in pd["unreleasedSlots"]
                    )
                )
            if pd["enTechAlternatives"]:
                lines.append("- Alternativas Tech EN disponibles en el mismo mazo: " + ", ".join(pd["enTechAlternatives"]))
            lines.append("")
    else:
        lines.append(
            f"- **0 mazos en `PENDING_REVIEW`**: los {len(ready_presets)} mazos `Set 7` de `{color}.docx` cuentan con sus 71 cartas (`1 Oshi · 50 Main · 20 Cheer`) 100% disponibles en el catálogo oficial EN."
        )

    out_report = WORK_ROOT / f"{color}_report.md"
    out_report.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"[{color}] Built {len(ready_presets)} READY presets -> {out_presets.relative_to(ROOT)}")
    print(f"[{color}] Wrote report -> {out_report.relative_to(ROOT)} (pending={len(pending_decks)})")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build and validate HoloArchive presets JSON & report")
    parser.add_argument("--color", required=True)
    args = parser.parse_args()
    build_color(args.color)


if __name__ == "__main__":
    main()
