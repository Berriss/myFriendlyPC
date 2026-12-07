#!/usr/bin/env python3
"""
Extract Set 7 deck guides, decklist images, and tech options from HoloArchive .docx exports.

Usage:
  python3 scripts/extract_holoarchive_docx.py --color white
  python3 scripts/extract_holoarchive_docx.py --all
"""

import argparse
import io
import json
import re
import zipfile
from pathlib import Path
import xml.etree.ElementTree as ET
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_ARCHIVE_DIR = ROOT / "resources" / "holoarchive"
DEFAULT_WORK_DIR = ROOT / "resources" / ".holoarchive_work"

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

AVAILABLE_COLORS = ("white", "blue", "red", "green", "purple", "yellow")

RATING_RE = re.compile(
    r"^(Early\s*Strength|Late\s*Strength|Difficulty|Consistency)\s*:\s*(.+)$",
    re.I,
)
SET_HEADING_RE = re.compile(r"^Set\s+(\d+)(?:\s*(?:EN|JP))?(?:\s*[-–~]\s*(\d+))?", re.I)
ANY_SET_OR_START_RE = re.compile(r"^(?:Set\s+\d|Start\s+deck\b|Live\s+start\s+deck\b|\(Outdated\b)", re.I)

TITLE_DISAMBIGUATIONS = {
    ("12 fans", "polka"): "Polka 12 Fans",
    ("8 fans", "polka"): "Polka 8 Fans",
    ("turbo cheer", "moona"): "Moona Turbo Cheer",
    ("mono koyori", "koyori 2"): "Mono Koyori 2",
    ("mono azki", "azki 2"): "Mono Azki 2",
    ("discard azki", "azki 2"): "Discard Azki 2",
}


def slugify(value: str) -> str:
    clean = re.sub(r"[^a-z0-9]+", "_", value.lower()).strip("_")
    return clean or "deck"


def clean_deck_title(raw_title: str, parent_title: str = "", variant: str = "") -> str:
    s = re.sub(r"\s+", " ", raw_title).strip().rstrip("/").strip()
    m = re.match(r"^The\s+(.+?)\s+Deck$", s, re.I)
    if m:
        s = m.group(1).strip()
    else:
        m2 = re.match(r"^(.+?)\s+Deck$", s, re.I)
        if m2:
            s = m2.group(1).strip()

    p_clean = re.sub(r"\s+", " ", parent_title).strip().rstrip("/").strip()
    pm = re.match(r"^(?:The\s+)?(.+?)\s+Deck$", p_clean, re.I)
    if pm:
        p_clean = pm.group(1).strip()

    disamb = TITLE_DISAMBIGUATIONS.get((s.lower(), p_clean.lower()))
    if disamb:
        s = disamb

    if variant:
        s = f"{s} ({variant})"

    base = s[: 120 - len(" [Chocolat]")]
    return f"{base} [Chocolat]"


def parse_docx_logical_tabs(docx_path: Path) -> tuple[list[dict], dict[str, bytes]]:
    with zipfile.ZipFile(docx_path) as zf:
        rels_xml = ET.fromstring(zf.read("word/_rels/document.xml.rels"))
        rels = {rel.attrib["Id"]: rel.attrib["Target"] for rel in rels_xml}
        doc = ET.fromstring(zf.read("word/document.xml"))
        media_cache: dict[str, bytes] = {}
        for target in set(rels.values()):
            arc_name = "word/" + target.lstrip("/")
            if arc_name in zf.namelist():
                media_cache[target] = zf.read(arc_name)

    body = doc.find(f"{{{W_NS}}}body")
    if body is None:
        return [], media_cache

    tabs: list[dict] = []
    for el in body:
        if el.tag.split("}")[-1] != "p":
            continue

        lines: list[list[tuple]] = [[]]
        for node in el:
            nt = node.tag.split("}")[-1]
            if nt == "r":
                rpr = node.find(f"{{{W_NS}}}rPr")
                sz = 0
                bold = False
                if rpr is not None:
                    sz_el = rpr.find(f"{{{W_NS}}}sz")
                    if sz_el is not None:
                        try:
                            sz = int(sz_el.attrib.get(f"{{{W_NS}}}val", "0"))
                        except ValueError:
                            sz = 0
                    b_el = rpr.find(f"{{{W_NS}}}b")
                    if b_el is not None and b_el.attrib.get(f"{{{W_NS}}}val", "true") not in ("0", "false"):
                        bold = True
                for sub in node:
                    st = sub.tag.split("}")[-1]
                    if st == "t" and sub.text:
                        lines[-1].append(("t", sub.text, sz, bold))
                    elif st == "br":
                        lines.append([])
                    elif st == "drawing":
                        for blip in sub.iter(f"{{{A_NS}}}blip"):
                            rid = blip.attrib.get(f"{{{R_NS}}}embed")
                            if rid and rid in rels:
                                lines[-1].append(("img", rels[rid], sz, bold))
            elif nt == "hyperlink":
                for rnode in node.findall(f"{{{W_NS}}}r"):
                    for tnode in rnode.findall(f"{{{W_NS}}}t"):
                        if tnode.text:
                            lines[-1].append(("t", tnode.text, 0, False))

        parsed_lines = []
        for tokens in lines:
            text = re.sub(r"\s+", " ", "".join(tok[1] for tok in tokens if tok[0] == "t")).strip()
            imgs = [tok[1] for tok in tokens if tok[0] == "img"]
            max_sz = max((tok[2] for tok in tokens if tok[0] == "t" and tok[1].strip()), default=0)
            is_bold = any(tok[3] for tok in tokens if tok[0] == "t" and tok[1].strip())
            parsed_lines.append(
                {
                    "text": text,
                    "imgs": imgs,
                    "max_sz": max_sz,
                    "is_bold": is_bold,
                }
            )

        first_text_line = next((ln for ln in parsed_lines if ln["text"]), None)
        if first_text_line and first_text_line["max_sz"] >= 60 and first_text_line["is_bold"]:
            tabs.append(
                {
                    "title": first_text_line["text"],
                    "lines": parsed_lines,
                }
            )
        elif tabs:
            tabs[-1]["lines"].extend(parsed_lines)

    return tabs, media_cache


def extract_tab_intro(lines: list[dict]) -> str:
    parts = []
    started = False
    for ln in lines:
        txt = ln["text"]
        if not started:
            if txt:
                started = True  # skip heading line itself
            continue
        if ln["is_bold"] and ANY_SET_OR_START_RE.match(txt):
            break
        if re.match(r"^Available tech options", txt, re.I):
            break
        if txt:
            parts.append(txt)
    return "\n".join(parts).strip()


def covers_target_set(heading: str, target_set: int = 7) -> bool:
    low = heading.lower()
    if "outdated" in low or "jp only" in low:
        return False
    m = SET_HEADING_RE.match(heading)
    if not m:
        return False
    start = int(m.group(1))
    end = int(m.group(2)) if m.group(2) else start
    return start <= target_set <= end


def parse_set_sections(lines: list[dict]) -> list[dict]:
    sections: list[dict] = []
    section_starts = []
    for li, ln in enumerate(lines):
        if ln["is_bold"] and ANY_SET_OR_START_RE.match(ln["text"]):
            section_starts.append(li)

    for idx, start_li in enumerate(section_starts):
        end_li = section_starts[idx + 1] if idx + 1 < len(section_starts) else len(lines)
        heading = lines[start_li]["text"]
        ratings: dict[str, str] = {}
        img_target = None
        img_li = None
        notes_before = []
        notes_after = []

        for k in range(start_li + 1, end_li):
            cur = lines[k]
            txt = cur["text"]
            if re.match(r"^Available tech options", txt, re.I):
                break
            if not img_target and cur["imgs"]:
                img_target = cur["imgs"][0]
                img_li = k
                continue
            if not txt:
                continue
            rm = RATING_RE.match(txt)
            if rm:
                key = re.sub(r"\s+", "", rm.group(1)).lower()
                ratings[key] = rm.group(2).strip()
            elif img_li is None:
                notes_before.append(txt)
            else:
                notes_after.append(txt)

        notes = notes_after if notes_after else notes_before
        sections.append(
            {
                "heading": heading,
                "covers_set7": covers_target_set(heading, 7),
                "ratings": ratings,
                "image_target": img_target,
                "notes": "\n".join(notes).strip(),
            }
        )

    return sections


def parse_tech_options(lines: list[dict]) -> list[dict]:
    last_set_li = -1
    for li, ln in enumerate(lines):
        if ln["is_bold"] and ANY_SET_OR_START_RE.match(ln["text"]):
            last_set_li = li

    tech_start = None
    for li in range(max(0, last_set_li + 1), len(lines)):
        if re.match(r"^Available tech options", lines[li]["text"], re.I):
            tech_start = li + 1

    if tech_start is None:
        return []

    sub = lines[tech_start:]
    img_indices = [i for i, ln in enumerate(sub) if ln["imgs"]]
    techs: list[dict] = []

    for pos, img_i in enumerate(img_indices):
        prev_bound = img_indices[pos - 1] + 1 if pos > 0 else 0
        next_img_i = img_indices[pos + 1] if pos + 1 < len(img_indices) else len(sub)

        # Title lines are non-empty text lines right before img_i (after blank line or prev_bound)
        title_lines = []
        k = img_i - 1
        while k >= prev_bound and sub[k]["text"]:
            title_lines.append(sub[k]["text"])
            k -= 1
        title_lines.reverse()
        title = " / ".join(title_lines).strip()

        # Description stops before the title block of the next image
        desc_end = next_img_i
        if pos + 1 < len(img_indices):
            # Walk back from next_img_i to find blank separator before next title
            t_start = next_img_i - 1
            while t_start > img_i and sub[t_start]["text"]:
                t_start -= 1
            desc_end = t_start

        desc_lines = [sub[d]["text"] for d in range(img_i + 1, desc_end) if sub[d]["text"]]
        techs.append(
            {
                "title": title or f"Tech {pos + 1}",
                "image_targets": list(sub[img_i]["imgs"]),
                "description_en": "\n".join(desc_lines).strip(),
            }
        )

    return techs


def save_image_bytes(raw_bytes: bytes, dest_path: Path) -> tuple[int, int]:
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(io.BytesIO(raw_bytes))
    size = im.size
    if dest_path.suffix.lower() == ".png":
        im.save(dest_path, format="PNG")
    else:
        dest_path.write_bytes(raw_bytes)
    return size


def extract_color(color: str, target_set: int = 7, work_root: Path = DEFAULT_WORK_DIR) -> dict:
    docx_path = DEFAULT_ARCHIVE_DIR / f"{color}.docx"
    if not docx_path.is_file():
        raise FileNotFoundError(f"No existe el archivo fuente: {docx_path}")

    out_dir = work_root / color
    decks_dir = out_dir / "decks"
    techs_dir = out_dir / "techs"
    decks_dir.mkdir(parents=True, exist_ok=True)
    techs_dir.mkdir(parents=True, exist_ok=True)

    tabs, media_cache = parse_docx_logical_tabs(docx_path)
    current_parent: dict | None = None
    decks_out: list[dict] = []
    seen_slugs: set[str] = set()

    for tab in tabs:
        title = tab["title"]
        low = title.lower()
        if any(skip in low for skip in ("holoarchive", "coloured decks", "tier list")):
            continue

        lines = tab["lines"]
        sections = parse_set_sections(lines)
        intro_text = extract_tab_intro(lines)

        if not sections:
            current_parent = {
                "title": title,
                "intro": intro_text,
            }
            continue

        is_standalone_title = bool(re.match(r"^The\s+.+\s+Deck$", title, re.I))
        same_as_parent = bool(current_parent and current_parent["title"].lower() == title.lower())
        if is_standalone_title and not same_as_parent:
            current_parent = None
        parent_ctx = current_parent if (not is_standalone_title or same_as_parent) else None

        set7_candidates = [s for s in sections if s["covers_set7"] and s["image_target"]]
        if not set7_candidates and target_set == 7:
            # Summer Extra Booster simultaneous release: accept Set 6 EN when no Set 7 list exists yet
            set7_candidates = [
                s
                for s in sections
                if re.match(r"^Set\s+6\s+EN\b", s["heading"], re.I)
                and "outdated" not in s["heading"].lower()
                and s["image_target"]
            ]
        if not set7_candidates:
            continue

        outdated_note = next(
            (s["heading"] for s in sections if "outdated" in s["heading"].lower()),
            "",
        )
        marked_outdated_set7 = bool(
            outdated_note and re.search(r"outdated\s+(?:by|in)\s+set\s*(?:6|7)\b", outdated_note, re.I)
        )

        # Resolve multiple valid Set 7 candidates:
        # 1) If an EN / EN Restriction version exists alongside general/JP Set 7, prefer EN only.
        # 2) Else if multiple candidates carry distinct parenthesized variants (e.g. Mono vs Lui), emit each.
        en_cands = [s for s in set7_candidates if re.search(r"\bEN\b", s["heading"], re.I)]
        selected_en_restriction = False
        chosen_entries: list[tuple[dict, str]] = []
        if en_cands and len(set7_candidates) > len(en_cands):
            chosen_entries = [(en_cands[0], "")]
            selected_en_restriction = bool(re.search(r"restriction", en_cands[0]["heading"], re.I))
        elif len(set7_candidates) >= 2:
            variants = []
            for s in set7_candidates:
                pm = re.search(r"\(([^)]+)\)", s["heading"])
                v = re.sub(r"\s+version$", "", pm.group(1), flags=re.I).strip() if pm else ""
                variants.append(v)
            if all(variants) and len(set(v.lower() for v in variants)) == len(variants):
                chosen_entries = list(zip(set7_candidates, variants))
            else:
                exact = next(
                    (s for s in set7_candidates if re.match(r"^Set\s+7\b(?!\s*[-~])", s["heading"], re.I)),
                    set7_candidates[0],
                )
                chosen_entries = [(exact, "")]
        else:
            chosen_entries = [(set7_candidates[0], "")]

        tech_entries_template = parse_tech_options(lines)

        for chosen, variant_label in chosen_entries:
            # Fallback ratings from closest earlier section if missing in chosen section
            chosen_idx = sections.index(chosen)
            ratings = dict(chosen["ratings"])
            for back_idx in range(chosen_idx - 1, -1, -1):
                for rk, rv in sections[back_idx]["ratings"].items():
                    ratings.setdefault(rk, rv)

            deck_name = clean_deck_title(
                title,
                parent_title=parent_ctx["title"] if parent_ctx else "",
                variant=variant_label,
            )
            slug = slugify(deck_name.removesuffix(" [Chocolat]"))
            if slug in seen_slugs:
                slug = f"{slug}_{len(decks_out) + 1}"
            seen_slugs.add(slug)

            deck_img_target = chosen["image_target"]
            deck_img_path = decks_dir / f"{slug}.png"
            deck_img_size = save_image_bytes(media_cache[deck_img_target], deck_img_path)

            tech_entries = []
            for t_idx, tech in enumerate(tech_entries_template, start=1):
                saved_paths = []
                for img_idx, tgt in enumerate(tech["image_targets"], start=1):
                    raw = media_cache.get(tgt)
                    if not raw:
                        continue
                    tp = techs_dir / f"{slug}_t{t_idx:02d}_{img_idx}.png"
                    w, h = save_image_bytes(raw, tp)
                    saved_paths.append(
                        {
                            "path": str(tp.relative_to(ROOT)),
                            "width": w,
                            "height": h,
                            "source_media": tgt,
                        }
                    )
                tech_entries.append(
                    {
                        "index": t_idx,
                        "title": tech["title"],
                        "description_en": tech["description_en"],
                        "images": saved_paths,
                    }
                )

            decks_out.append(
                {
                    "color": color,
                    "slug": slug,
                    "raw_title": title,
                    "name": deck_name,
                    "section_heading": chosen["heading"],
                    "variant": variant_label,
                    "outdated_note": outdated_note,
                    "marked_outdated_set7": marked_outdated_set7,
                    "selected_en_restriction": selected_en_restriction,
                    "parent_title": parent_ctx["title"] if parent_ctx else "",
                    "parent_intro": parent_ctx["intro"] if parent_ctx else "",
                    "deck_intro": intro_text,
                    "section_notes": chosen["notes"],
                    "ratings": {
                        "early_strength": ratings.get("earlystrength", ""),
                        "late_strength": ratings.get("latestrength", ""),
                        "difficulty": ratings.get("difficulty", ""),
                        "consistency": ratings.get("consistency", ""),
                    },
                    "deck_image": {
                        "path": str(deck_img_path.relative_to(ROOT)),
                        "width": deck_img_size[0],
                        "height": deck_img_size[1],
                        "source_media": deck_img_target,
                    },
                    "techs": tech_entries,
                }
            )

    manifest = {
        "color": color,
        "target_set": target_set,
        "source_docx": str(docx_path.relative_to(ROOT)),
        "deck_count": len(decks_out),
        "decks": decks_out,
    }
    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract Set 7 HoloArchive decks from .docx")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--color", choices=AVAILABLE_COLORS, help="Color archive to extract")
    group.add_argument("--all", action="store_true", help="Extract all available colors")
    parser.add_argument("--set", type=int, default=7, help="Target Set number (default: 7)")
    args = parser.parse_args()

    colors = list(AVAILABLE_COLORS) if args.all else [args.color]
    for c in colors:
        manifest = extract_color(c, target_set=args.set)
        print(f"[{c}] Extracted {manifest['deck_count']} decks for Set {args.set} -> resources/.holoarchive_work/{c}/manifest.json")
        for d in manifest["decks"]:
            print(
                f"  - {d['name']:28s} | {d['section_heading']:10s} | diff={d['ratings']['difficulty'] or '-':11s} | img={d['deck_image']['width']}x{d['deck_image']['height']} | techs={len(d['techs'])}"
            )


if __name__ == "__main__":
    main()
