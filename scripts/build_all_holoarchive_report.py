#!/usr/bin/env python3
"""
Generate consolidated multi-color HoloArchive ingestion report across all 6 colors.

Usage:
  python3 scripts/build_all_holoarchive_report.py
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORK_ROOT = ROOT / "resources" / ".holoarchive_work"
COLORS = ("white", "blue", "green", "purple", "red", "yellow")


def build_consolidated_report() -> Path:
    per_color_summary = []
    ready_rows = []
    omitted_rows = []
    pending_rows = []
    total_extracted = 0
    total_ready = 0
    total_pending = 0

    for color in COLORS:
        work_dir = WORK_ROOT / color
        manifest_p = work_dir / "manifest.json"
        matched_p = work_dir / "matched.json"
        presets_p = WORK_ROOT / f"{color}_presets.json"
        if not (manifest_p.is_file() and matched_p.is_file() and presets_p.is_file()):
            raise FileNotFoundError(f"Missing outputs for color {color} under {work_dir}")

        manifest = json.loads(manifest_p.read_text(encoding="utf-8"))
        matched = json.loads(matched_p.read_text(encoding="utf-8"))
        presets_data = json.loads(presets_p.read_text(encoding="utf-8"))

        man_by_slug = {d["slug"]: d for d in manifest["decks"]}
        matched_by_slug = {d["slug"]: d for d in matched["decks"]}
        presets = presets_data["presets"]

        ready_cnt = len(presets)
        pending_cnt = len([d for d in matched["decks"] if d["status"] != "READY"])
        extracted_cnt = len(manifest["decks"])
        total_extracted += extracted_cnt
        total_ready += ready_cnt
        total_pending += pending_cnt

        per_color_summary.append(
            {
                "color": color.title(),
                "extracted": extracted_cnt,
                "ready": ready_cnt,
                "pending": pending_cnt,
            }
        )

        for p in presets:
            slug = p["slug"]
            man = man_by_slug[slug]
            m_cnt = sum(c["quantity"] for c in p["cards"] if c["zone"] == "main")
            c_cnt = sum(c["quantity"] for c in p["cards"] if c["zone"] == "cheer")
            omitted = p["meta"].get("omittedTechs") or []
            notes = []
            if man.get("marked_outdated_set7"):
                notes.append(man.get("outdated_note") or "Outdated Set 7")
            if man.get("selected_en_restriction"):
                notes.append("EN Restriction")
            ready_rows.append(
                {
                    "color": color.title(),
                    "name": p["name"],
                    "section": p["meta"].get("section") or "",
                    "difficulty": p["difficulty"],
                    "playstyle": p["playstyle"],
                    "counts": f"1 / {m_cnt} / {c_cnt}",
                    "techs_en": len(p["replacementOptions"]),
                    "techs_jp": len(omitted),
                    "notes": "; ".join(notes),
                }
            )
            if omitted:
                omitted_rows.append(
                    {"color": color.title(), "name": p["name"], "omitted": omitted}
                )

        for slug, mdeck in matched_by_slug.items():
            if mdeck["status"] == "READY":
                continue
            man = man_by_slug[slug]
            pending_techs = [
                it.get("name") or it.get("cardNumber")
                for t in mdeck["techs"]
                for it in t["items"]
                if it.get("status") == "matched"
            ]
            cnt = mdeck["counts"]
            missing_copies = max(0, 71 - (cnt["oshi"] + cnt["main"] + cnt["cheer"]))
            unrel = mdeck.get("unreleased_slots") or []
            pending_rows.append(
                {
                    "color": color.title(),
                    "name": man["name"],
                    "section": man.get("section_heading") or "",
                    "counts": cnt,
                    "missingCopies": missing_copies,
                    "unreleasedSlots": unrel,
                    "enTechs": pending_techs,
                    "flaggedSlots": mdeck.get("flagged_slots") or [],
                }
            )

    lines = [
        "# Reporte Consolidado HoloArchive — Todos los Colores (`[Chocolat]`)",
        "",
        f"- **Mazos candidatos extraídos (`Set 7`):** {total_extracted}",
        f"- **Clasificados `READY` y cargados en SQLite (`1 Oshi · 50 Main · 20 Cheer`):** {total_ready}",
        f"- **Clasificados `PENDING_REVIEW` (Opción B — cartas JP/Set 8+ no liberadas en EN):** {total_pending}",
        "",
        "## Resumen por Color",
        "",
        "| Color | Extraídos (`Set 7`) | `READY` (cargados) | `PENDING_REVIEW` |",
        "| --- | --- | --- | --- |",
    ]
    for s in per_color_summary:
        lines.append(f"| {s['color']} | {s['extracted']} | {s['ready']} | {s['pending']} |")
    lines.append(f"| **Total** | **{total_extracted}** | **{total_ready}** | **{total_pending}** |")

    lines.extend(
        [
            "",
            "## Inventario Global de Mazos `READY` (`tier = \"Trial\"`, Mulligan vacío)",
            "",
            "| # | Color | Mazo | Sección | Dificultad | Arquetipo | Cartas | Techs EN | Techs JP omitidas | Notas |",
            "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
        ]
    )
    for idx, r in enumerate(ready_rows, 1):
        lines.append(
            f"| {idx} | {r['color']} | {r['name']} | {r['section']} | {r['difficulty']} | {r['playstyle']} | {r['counts']} | {r['techs_en']} | {r['techs_jp']} | {r['notes']} |"
        )

    lines.extend(["", "## Mazos `PENDING_REVIEW` (Opción B — Detalle Completo)", ""])
    if pending_rows:
        for pd in pending_rows:
            c = pd["counts"]
            lines.append(f"### [{pd['color']}] {pd['name']} ({pd['section']})")
            lines.append(
                f"- Conteo resuelto en catálogo EN: `{c['oshi']} Oshi / {c['main']} Main / {c['cheer']} Cheer` (faltan `{pd['missingCopies']}` copias para 71)."
            )
            if pd["unreleasedSlots"]:
                lines.append(
                    "- Cartas JP/Set 8+ faltantes: "
                    + ", ".join(
                        f"{u['slot']} (x{u['quantity']} — {u['match'].get('unreleasedLabel', 'JP/Set 8+')})"
                        for u in pd["unreleasedSlots"]
                    )
                )
            if pd["flaggedSlots"]:
                lines.append("- Slots marcados para revisión: " + ", ".join(pd["flaggedSlots"]))
            if pd["enTechs"]:
                lines.append("- Alternativas Tech EN disponibles del mismo mazo: " + ", ".join(pd["enTechs"]))
            lines.append("")
    else:
        lines.append("- **0 mazos en `PENDING_REVIEW`** en los 6 colores.")

    lines.extend(["", "## Resumen de Techs JP / Set 8+ Omitidas en `READY`", ""])
    if omitted_rows:
        for row in omitted_rows:
            lines.append(f"- **[{row['color']}] {row['name']}**: {', '.join(row['omitted'])}")
    else:
        lines.append("- Ninguna tech omitida.")

    out_path = WORK_ROOT / "all_colors_report.md"
    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote consolidated report -> {out_path.relative_to(ROOT)} (extracted={total_extracted}, ready={total_ready}, pending={total_pending})")
    return out_path


def main() -> None:
    build_consolidated_report()


if __name__ == "__main__":
    main()
