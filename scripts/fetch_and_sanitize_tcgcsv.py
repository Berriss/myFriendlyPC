#!/usr/bin/env python3
"""
Fetcher and sanitizer for Hololive Official Card Game (TCGCSV categoryId = 87).

Usage:
  python3 scripts/fetch_and_sanitize_tcgcsv.py --fetch-only
  python3 scripts/fetch_and_sanitize_tcgcsv.py --sanitize-only
  python3 scripts/fetch_and_sanitize_tcgcsv.py
"""

from __future__ import annotations

import argparse
import csv
import html
import io
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

if __package__:
    from .arts_critical import apply_verified
else:
    from arts_critical import apply_verified

CATEGORY_ID = 87
BASE_URL = f"https://tcgcsv.com/tcgplayer/{CATEGORY_ID}"
USER_AGENT = "HololiveOCGTracker/1.0 (+local-collection-app)"

ROOT_DIR = Path(__file__).resolve().parent.parent
RESOURCES_DIR = ROOT_DIR / "resources"
EDITIONS_DIR = RESOURCES_DIR / "editions"

RARITY_CODE_MAP = {
    "common": "C",
    "uncommon": "U",
    "rare": "R",
    "double rare": "RR",
    "super rare": "SR",
    "ultra rare": "UR",
    "secret rare": "SEC",
    "holomem rare": "HR",
    "oshi common": "OC",
    "oshi super rare": "OSR",
    "oshi ultra rare": "OUR",
    "special": "S",
    "special yell": "SY",
    "promo": "P",
}

ARTS_COLOR_PREFIX_MAP = {
    "W": "White",
    "G": "Green",
    "R": "Red",
    "B": "Blue",
    "P": "Purple",
    "Y": "Yellow",
}

COLOR_ORDER = ("White", "Green", "Red", "Blue", "Purple", "Yellow")
COLOR_ORDER_INDEX = {color: idx for idx, color in enumerate(COLOR_ORDER)}

# Verified against hololive-official-cardgame.com where TCGCSV omitted Color / Buzz metadata.
HBP06_BUZZ_CARD_NUMBERS = frozenset({
    "hBP06-013",
    "hBP06-026",
    "hBP06-052",
    "hBP06-065",
    "hBP06-076",
})

CARD_NUMBER_COLOR_RANGES = (
    ("hBP06-", 1, 2, "White"),
    ("hBP06-", 3, 3, "Green"),
    ("hBP06-", 4, 5, "Red"),
    ("hBP06-", 6, 6, "Blue"),
    ("hBP06-", 7, 7, "Purple"),
    ("hBP06-", 8, 8, "Yellow"),
    ("hBP06-", 9, 21, "White"),
    ("hBP06-", 22, 33, "Green"),
    ("hBP06-", 34, 47, "Red"),
    ("hBP06-", 48, 60, "Blue"),
    ("hBP06-", 61, 71, "Purple"),
    ("hBP06-", 72, 83, "Yellow"),
    ("hBP06-", 84, 84, "Colorless"),
    ("hSD10-", 1, 6, "Green"),
    ("hSD10-", 7, 9, "Purple"),
    ("hSD10-", 10, 10, "Colorless"),
    ("hSD11-", 1, 6, "Yellow"),
    ("hSD11-", 7, 9, "Blue"),
)

BLOOM_OVERRIDE_GROUPS: dict[str, tuple[str, ...]] = {
    "Debut": (
        "hBP06-009", "hBP06-010", "hBP06-015", "hBP06-016", "hBP06-022", "hBP06-023",
        "hBP06-028", "hBP06-034", "hBP06-035", "hBP06-040", "hBP06-041", "hBP06-048",
        "hBP06-049", "hBP06-057", "hBP06-061", "hBP06-062", "hBP06-067", "hBP06-072",
        "hBP06-073", "hBP06-078", "hSD10-002", "hSD10-007", "hSD11-002", "hSD11-007",
    ),
    "1st": (
        "hBP06-011", "hBP06-012", "hBP06-013", "hBP06-017", "hBP06-018", "hBP06-019",
        "hBP06-024", "hBP06-025", "hBP06-026", "hBP06-029", "hBP06-030", "hBP06-032",
        "hBP06-033", "hBP06-036", "hBP06-037", "hBP06-038", "hBP06-042", "hBP06-043",
        "hBP06-044", "hBP06-050", "hBP06-051", "hBP06-052", "hBP06-058", "hBP06-059",
        "hBP06-063", "hBP06-064", "hBP06-065", "hBP06-068", "hBP06-069", "hBP06-074",
        "hBP06-075", "hBP06-076", "hBP06-079", "hBP06-080", "hBP06-083", "hSD10-003",
        "hSD10-004", "hSD10-005", "hSD10-008", "hSD11-003", "hSD11-004", "hSD11-005",
        "hSD11-008",
    ),
    "2nd": (
        "hBP06-014", "hBP06-020", "hBP06-021", "hBP06-027", "hBP06-031", "hBP06-039",
        "hBP06-045", "hBP06-046", "hBP06-047", "hBP06-053", "hBP06-054", "hBP06-055",
        "hBP06-056", "hBP06-060", "hBP06-066", "hBP06-070", "hBP06-071", "hBP06-077",
        "hBP06-081", "hBP06-082", "hSD10-006", "hSD10-009", "hSD11-006", "hSD11-009",
    ),
    "Spot": (
        "hBP06-084", "hSD10-010",
    ),
}

CARD_NUMBER_BLOOM_OVERRIDES: dict[str, str] = {
    cn: level
    for level, numbers in BLOOM_OVERRIDE_GROUPS.items()
    for cn in numbers
}

# Verified Debut holomems whose printed card has the [Extra] unlimited rule badge
# that upstream TCGCSV omitted from effectText.
UNLIMITED_DEBUT_OVERRIDES: set[str] = {
    "hBP06-015",
    "hSD10-007",
}

# Verified official EN Oshi Stage Skill texts (en.hololive-official-cardgame.com)
# omitted by TCGplayer/TCGCSV upstream.
OSHI_STAGE_SKILL_OVERRIDES: dict[str, str] = {
    "hEB01-001": "Seaside Venus\nAt the end of your turn, if your center holomem and collab holomem are <Tokino Sora>, put the top card of your deck as holo Power. Additionally, if you have a 2nd holomem on your stage, draw 1 card.",
    "hEB01-002": "Return of the Seductress\nAt the beginning of your performance phase, if you have a collab holomem, you may bloom your center holomem <Houshou Marine> that bloomed this turn once more using a blue holomem from your hand.",
    "hEB01-003": "\"Koyo Color Observation\"-- Assistants Only\nIncrease the number of cards revealed from the top of your deck by your Oshi Skill and the abilities of your yellow <Hakui Koyori> by +1 for each <Koyori's Assistants> on your stage.",
    "hBP07-001": "Hoof, Hoof, Live\nWhen your <Tsunomaki Watame> used Arts, put the top card of your deck as holo Power.",
    "hBP07-004": "Haachama Now\n[1/Turn] During your turn, when your <Akai Haato> is returned from your stage to your deck by your ability, draw 2 cards.",
    "hBP07-006": "ETERNiTY FRONTiER\nYour center holomem <AZKi> gets Arts+20 for each of your holo Power.",
}


def normalize_oshi_skill_linebreaks(text: str) -> tuple[str, bool]:
    if not text or "\n" in text:
        return text, False
    updated = text
    changed = False
    for marker in (" [1/Turn] ", " [1/Game] "):
        if marker in updated:
            updated = updated.replace(marker, "\n" + marker[1:])
            changed = True
    return updated, changed


def reconcile_oshi_skills(cleaned_records: list[dict[str, Any]]) -> None:
    prefixes = ("Oshi Stage Skill: ", "Oshi Skill: ", "SP Oshi Skill: ")
    for rec in cleaned_records:
        if rec.get("itemCategory") != "card" or rec.get("cardType") != "Oshi Holomem":
            continue
        changed = False
        for field in ("oshiSkill", "spOshiSkill"):
            norm, did_change = normalize_oshi_skill_linebreaks(str(rec.get(field) or ""))
            if did_change:
                rec[field] = norm
                changed = True

        eff = str(rec.get("effectText") or "")
        if eff:
            parts = eff.split("\n\n")
            eff_changed = False
            for idx, part in enumerate(parts):
                for prefix in prefixes:
                    if part.startswith(prefix):
                        norm_body, did_change = normalize_oshi_skill_linebreaks(part[len(prefix):])
                        if did_change:
                            parts[idx] = prefix + norm_body
                            eff_changed = True
                        break
            if eff_changed:
                eff = "\n\n".join(parts)
                rec["effectText"] = eff
                changed = True

        has_stage = any(sec.startswith("Oshi Stage Skill: ") for sec in eff.split("\n\n"))
        if not has_stage:
            cn = str(rec.get("cardNumber") or "").strip()
            ov = OSHI_STAGE_SKILL_OVERRIDES.get(cn)
            if ov:
                stage_sec = f"Oshi Stage Skill: {ov}"
                rec["effectText"] = f"{stage_sec}\n\n{eff}" if eff.strip() else stage_sec
                changed = True

        if changed:
            rec["sanitizedFlag"] = True


def slugify(text: str, max_len: int = 48) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "_", text.strip().lower()).strip("_")
    return slug[:max_len] if slug else "edition"


def http_get_bytes(url: str, retries: int = 3, timeout: int = 30) -> bytes:
    last_err: Exception | None = None
    for attempt in range(1, retries + 1):
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "application/json, text/csv, */*",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(0.8 * attempt)
    raise RuntimeError(f"Failed to fetch {url}: {last_err}")


def fetch_all() -> None:
    RESOURCES_DIR.mkdir(parents=True, exist_ok=True)
    EDITIONS_DIR.mkdir(parents=True, exist_ok=True)

    print(f"Fetching groups JSON from {BASE_URL}/groups ...")
    groups_raw = http_get_bytes(f"{BASE_URL}/groups")
    groups_data = json.loads(groups_raw.decode("utf-8"))
    (RESOURCES_DIR / "groups.json").write_bytes(groups_raw)

    print(f"Fetching Groups.csv from {BASE_URL}/Groups.csv ...")
    try:
        groups_csv_raw = http_get_bytes(f"{BASE_URL}/Groups.csv")
        (RESOURCES_DIR / "Groups.csv").write_bytes(groups_csv_raw)
    except Exception as exc:
        print(f"Warning: could not fetch Groups.csv directly ({exc}), continuing with groups.json")

    groups = groups_data.get("results", [])
    print(f"Found {len(groups)} editions in category {CATEGORY_ID}.")

    for idx, group in enumerate(groups, start=1):
        group_id = group["groupId"]
        name = group.get("name", f"group_{group_id}")
        abbr = group.get("abbreviation") or ""
        dir_name = f"{group_id}_{slugify(f'{abbr}_{name}' if abbr else name)}"
        edition_dir = EDITIONS_DIR / dir_name
        edition_dir.mkdir(parents=True, exist_ok=True)

        print(f"[{idx}/{len(groups)}] Fetching {group_id} ({name}) -> {edition_dir.name}")
        for filename, endpoint in (
            ("products.json", "products"),
            ("prices.json", "prices"),
            ("ProductsAndPrices.csv", "ProductsAndPrices.csv"),
        ):
            url = f"{BASE_URL}/{group_id}/{endpoint}"
            try:
                payload = http_get_bytes(url)
                (edition_dir / filename).write_bytes(payload)
            except Exception as exc:
                print(f"  Warning: failed {url}: {exc}", file=sys.stderr)
        time.sleep(0.1)

    print("Fetch complete.")


HTML_TAG_RE = re.compile(
    r"</?(?:a|b|i|u|em|strong|span|div|ul|ol|li|hr|sup|sub|font|img|h[1-6])(?:\s+[^>]*)?\s*/?>",
    re.I,
)
HTML_BR_RE = re.compile(r"<br\s*/?>", re.I)
HTML_P_CLOSE_RE = re.compile(r"</p\s*>", re.I)
HTML_P_OPEN_RE = re.compile(r"<p(?:\s+[^>]*)?>", re.I)


def strip_unmatched_gt(text: str) -> str:
    """Drop stray trailing `>` attached to a word/quote while preserving `<Card Name>` refs."""
    out_lines: list[str] = []
    for line in text.split("\n"):
        chars: list[str] = []
        in_angle = False
        prev_alnum = False
        for ch in line:
            if ch == "<":
                in_angle = True
                chars.append(ch)
                prev_alnum = False
            elif ch == ">":
                if in_angle:
                    in_angle = False
                    chars.append(ch)
                elif not prev_alnum:
                    chars.append(ch)
                prev_alnum = False
            else:
                chars.append(ch)
                prev_alnum = ch.isascii() and ch.isalnum()
        out_lines.append("".join(chars))
    return "\n".join(out_lines)


def clean_html_and_spacing(raw: str | None) -> tuple[str, dict[str, bool]]:
    flags = {
        "had_html": False,
        "had_crlf": False,
        "had_spacing_fix": False,
        "had_typo_fix": False,
        "had_comma": False,
        "had_quotes": False,
    }
    if not raw:
        return "", flags

    flags["had_comma"] = "," in raw
    flags["had_quotes"] = '"' in raw
    flags["had_crlf"] = "\r" in raw

    if (
        HTML_BR_RE.search(raw)
        or HTML_P_CLOSE_RE.search(raw)
        or HTML_P_OPEN_RE.search(raw)
        or HTML_TAG_RE.search(raw)
        or any(ent in raw for ent in ("&amp;", "&quot;", "&#", "&lt;", "&gt;", "&nbsp;"))
    ):
        flags["had_html"] = True

    text = raw.replace("\r\n", "\n").replace("\r", "\n")
    text = HTML_BR_RE.sub("\n", text)
    text = HTML_P_CLOSE_RE.sub("\n", text)
    text = HTML_P_OPEN_RE.sub("", text)
    text = HTML_TAG_RE.sub("", text)
    unescaped = html.unescape(text)

    # Fix known TCGCSV C->N corruptions & malformed upstream tokens
    fixed_up = (
        unescaped.replace("Nenter Position", "Center Position")
        .replace("Nollab Position", "Collab Position")
        .replace("[Nolorless]", "[Colorless]")
        .replace("#Shirakami's Nharacter", "#Shirakami's Character")
        .replace("Mori Nalliope", "Mori Calliope")
        .replace(
            "[Center PositionCollab Position Only]",
            "[Center Position·Collab Position Only]",
        )
        .replace("[#IDGen 3]", "[#ID Gen 3]")
        .replace("[+R50]", "[R+50]")
        .replace("(Mori Calliop)e", "<Mori Calliope>")
    )
    fixed_up = re.sub(r"return\s+2\s+holomem\s+with\s+\[1N\]", "return 2 holomem with [#EN]", fixed_up)
    fixed_up = re.sub(r"\[([WGRBPY])\s+\+(\d+)\]", r"[\1+\2]", fixed_up)

    # Repair unbalanced delimiter typos without stripping valid `<Name>` card references
    typo_fixed = re.sub(r"<([^<>()]+)\)\s+or\s+\(([^<>()]+)>", r"<\1> or <\2>", fixed_up)
    typo_fixed = re.sub(r'"([A-Za-z0-9][A-Za-z0-9 \'\-\.!~&]+)>', r'"\1"', typo_fixed)
    typo_fixed = re.sub(r"\(([A-Za-z0-9][A-Za-z0-9 \'\-\.!~&]+)>", r"<\1>", typo_fixed)
    typo_fixed = re.sub(r"(^|\s)\]([A-Za-z0-9][^\[\]]*\])", r"\1[\2", typo_fixed)
    typo_fixed = strip_unmatched_gt(typo_fixed)
    if typo_fixed != unescaped:
        flags["had_typo_fix"] = True

    # Fix common TCGplayer concatenation bugs like "LIMITEDUsable" or '"Gift"Overwrite'
    fixed = re.sub(r"\bLIMITED(?=Usable|You|This|Only|1)", "LIMITED: ", typo_fixed)
    fixed = re.sub(r'("(?:Gift|Bloom Effect|Collab Effect)")(?=[A-Za-z])', r"\1 ", fixed)
    fixed = re.sub(r"([a-z0-9]):([A-Z])", r"\1: \2", fixed)
    fixed = re.sub(r"\]([A-Za-z])", r"] \1", fixed)
    if fixed != typo_fixed:
        flags["had_spacing_fix"] = True

    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in fixed.split("\n")]
    cleaned_lines = "\n".join(line for line in lines if line and line != "wned).")
    cleaned = re.sub(r"(?m)^(\[[WGRBPYN]+\])\n([A-Za-z])", r"\1 \2", cleaned_lines)
    if cleaned != cleaned_lines:
        flags["had_spacing_fix"] = True
    return cleaned, flags


def normalize_rarity(raw: str | None, name: str) -> tuple[str, str]:
    val = (raw or "").strip()
    if val:
        code = RARITY_CODE_MAP.get(val.lower(), val)
        return code, val
    m = re.search(r"\((OUR|OSR|SEC|SSR|UR|SR|RR|OC|SY|HR|R|U|C|S|P)\)", name)
    if m:
        code = m.group(1)
        return code, code
    return "", ""


def canonicalize_color_value(val: str) -> str:
    tokens: list[str] = []
    for raw_part in re.split(r"[;/]", val or ""):
        part = raw_part.strip()
        if not part:
            continue
        low = part.lower()
        if low in ("neutral", "colorless"):
            norm = "Colorless"
        else:
            norm = part[:1].upper() + part[1:].lower()
        if norm not in tokens:
            tokens.append(norm)
    if not tokens:
        return ""
    if "Colorless" in tokens and len(tokens) > 1:
        tokens = [t for t in tokens if t != "Colorless"]
    tokens.sort(key=lambda c: COLOR_ORDER_INDEX.get(c, 99))
    return " / ".join(tokens)


def lookup_card_number_color_override(card_number: str) -> str | None:
    m = re.match(r"^(hBP06-|hSD10-|hSD11-)(\d+)$", (card_number or "").strip())
    if not m:
        return None
    prefix, num = m.group(1), int(m.group(2))
    for p, lo, hi, color in CARD_NUMBER_COLOR_RANGES:
        if p == prefix and lo <= num <= hi:
            return color
    return None


def extract_arts_colors(arts1: str, arts2: str) -> list[str]:
    found_colors: list[str] = []
    for bracket in re.findall(r"\[([WGRBPYN]+)\]", f"{arts1} {arts2}"):
        for ch in bracket:
            c = ARTS_COLOR_PREFIX_MAP.get(ch)
            if c and c not in found_colors:
                found_colors.append(c)
    found_colors.sort(key=lambda c: COLOR_ORDER_INDEX.get(c, 99))
    return found_colors


def normalize_card_type(raw: str | None, rarity_name: str, card_number: str, ext_map: dict[str, str], name: str, item_category: str) -> tuple[str, bool]:
    if item_category == "sealed":
        return "Sealed", False

    val = (raw or "").strip()
    cn = card_number.strip()
    if cn in HBP06_BUZZ_CARD_NUMBERS:
        return "Buzz Holomem", not bool(val)

    if val:
        low = val.lower()
        if low == "oshi holomem":
            return "Oshi Holomem", False
        if low == "buzz holomem":
            return "Buzz Holomem", False
        if low == "holomem":
            return "Holomem", False
        if low == "support":
            return "Support", False
        if low == "cheer":
            return "Cheer", False
        return val, False

    # Infer missing CardType from sibling attributes
    r_low = rarity_name.lower()
    if "oshi" in r_low or "Life" in ext_map or "Oshi Skill" in ext_map or card_number.startswith("hYS"):
        return "Oshi Holomem", True
    if card_number.startswith("hY") or "cheer" in name.lower():
        return "Cheer", True
    if "you get life-2" in (ext_map.get("Special Rules") or "").lower():
        return "Buzz Holomem", True
    if "HP" in ext_map or "Arts 1" in ext_map or "BloomLevel" in ext_map:
        return "Holomem", True
    if "Description" in ext_map or "Subtype" in ext_map:
        return "Support", True
    return "Support", True


def normalize_color(raw: str | None, card_type: str, arts1: str, arts2: str, name: str, item_category: str, card_number: str = "") -> tuple[str, bool]:
    if item_category == "sealed":
        return "", False

    val = (raw or "").strip()
    if card_type != "Support":
        override = lookup_card_number_color_override(card_number)
        if override and not val:
            return override, True

    if val:
        return canonicalize_color_value(val), False

    if card_type == "Support":
        return "Colorless", True

    # Infer from Arts cost brackets like [W], [G], [R], [B], [P], [Y], [BN], [GNN]
    found_colors = extract_arts_colors(arts1, arts2)
    if found_colors:
        return " / ".join(found_colors), True

    # Restrict name-based color inference to Cheer cards (avoid matching e.g. Immergreen)
    if card_type == "Cheer":
        low_name = name.lower()
        for color_name in COLOR_ORDER:
            if re.search(rf"\b{color_name.lower()}\b", low_name):
                return color_name, True

    return "Colorless", True


def reconcile_catalog_records(cleaned_records: list[dict[str, Any]]) -> None:
    """Propagate verified cardNumber overrides, Buzz classifications, and sibling majority colors."""
    reconcile_oshi_skills(cleaned_records)
    groups_by_cn: dict[str, list[dict[str, Any]]] = {}
    for rec in cleaned_records:
        if rec.get("itemCategory") != "card" or rec.get("cardType") == "Support":
            continue
        cn = str(rec.get("cardNumber") or "").strip()
        if cn:
            groups_by_cn.setdefault(cn, []).append(rec)

    for cn, group in groups_by_cn.items():
        # 1) CardType & BloomLevel consistency across reprints/promos
        is_buzz = cn in HBP06_BUZZ_CARD_NUMBERS or any(r.get("cardType") == "Buzz Holomem" for r in group)
        if is_buzz:
            for r in group:
                if r.get("cardType") not in ("Oshi Holomem", "Buzz Holomem"):
                    r["cardType"] = "Buzz Holomem"
                    r["sanitizedFlag"] = True

        override_bloom = CARD_NUMBER_BLOOM_OVERRIDES.get(cn, "")
        known_bloom = override_bloom or ("1st" if cn in HBP06_BUZZ_CARD_NUMBERS else "")
        if not known_bloom:
            for r in group:
                bl = str(r.get("bloomLevel") or "").strip()
                if bl:
                    known_bloom = bl
                    break
        if known_bloom:
            for r in group:
                if r.get("cardType") in ("Holomem", "Buzz Holomem"):
                    cur_bl = str(r.get("bloomLevel") or "").strip()
                    if (override_bloom and cur_bl != known_bloom) or not cur_bl:
                        r["bloomLevel"] = known_bloom
                        r["sanitizedFlag"] = True

        # 1b) Propagate [Extra] unlimited rule across Debut Holomem reprints
        unlim_rule_text = "[Extra] You may include any number of this holomem in the deck"
        has_unlimited_debut = cn in UNLIMITED_DEBUT_OVERRIDES or any(
            r.get("cardType") in ("Holomem", "Buzz Holomem")
            and str(r.get("bloomLevel") or "").strip().lower() == "debut"
            and "you may include any number" in str(r.get("effectText") or "").lower()
            for r in group
        )
        if has_unlimited_debut:
            for r in group:
                is_debut = (
                    r.get("cardType") in ("Holomem", "Buzz Holomem")
                    and str(r.get("bloomLevel") or "").strip().lower() == "debut"
                )
                eff = str(r.get("effectText") or "")
                if is_debut and "you may include any number" not in eff.lower():
                    if not str(r.get("specialRules") or "").strip():
                        r["specialRules"] = unlim_rule_text
                    r["effectText"] = (
                        f"{eff.rstrip()}\n\nSpecial Rules: {unlim_rule_text}"
                        if eff.strip()
                        else f"Special Rules: {unlim_rule_text}"
                    )
                    r["sanitizedFlag"] = True

        # 2) Color consistency across sets and UR printings
        override = lookup_card_number_color_override(cn)
        if override:
            for r in group:
                if r.get("color") != override:
                    r["color"] = override
                    r["sanitizedFlag"] = True
            continue

        color_counts: dict[str, int] = {}
        arts_colors: list[str] = []
        for r in group:
            c = str(r.get("color") or "").strip()
            if c and c != "Colorless":
                color_counts[c] = color_counts.get(c, 0) + 1
            if not arts_colors:
                arts_colors = extract_arts_colors(r.get("arts1") or "", r.get("arts2") or "")

        if color_counts:
            winning_color = max(
                color_counts.keys(),
                key=lambda col: (
                    color_counts[col],
                    1 if " / " in col else 0,
                    1 if (arts_colors and any(ac in col for ac in arts_colors)) else 0,
                ),
            )
            for r in group:
                if r.get("color") != winning_color:
                    r["color"] = winning_color
                    r["sanitizedFlag"] = True

    reconcile_tags_and_subtypes(cleaned_records)


def _normalize_holomem_base_name(raw_name: str) -> str:
    stripped = re.sub(r"\s*\([^)]*\)", "", raw_name or "")
    stripped = re.sub(r"\s*-\s*h[a-z]{2}\d+-\d+.*$", "", stripped, flags=re.I)
    clean = re.sub(r"\s+", " ", stripped).strip()
    if clean.lower() == "ouro kuronii":
        return "Ouro Kronii"
    return clean


def _parse_tag_tokens(raw_tags: str) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for part in re.split(r"[;,]", raw_tags or ""):
        trimmed = part.strip()
        if not trimmed:
            continue
        with_hash = trimmed if trimmed.startswith("#") else f"#{trimmed}"
        norm = with_hash.lower()
        if norm not in seen:
            seen.add(norm)
            out.append(with_hash)
    return out


def reconcile_tags_and_subtypes(cleaned_records: list[dict[str, Any]]) -> None:
    """Restore missing #Tags and Support subtypes across hBP06/hSD10/hSD11, reprints, and Promos."""
    # 1) Exact overrides by cardNumber
    for rec in cleaned_records:
        if rec.get("itemCategory") != "card":
            continue
        cn_upper = str(rec.get("cardNumber") or "").strip().upper()
        if cn_upper == "HBP06-084":
            if not str(rec.get("tags") or "").strip():
                rec["tags"] = "#JP;#holoX;#Kemomimi"
                rec["sanitizedFlag"] = True
        elif cn_upper == "HBP06-083":
            if not str(rec.get("tags") or "").strip():
                rec["tags"] = "#JP;#Gen 2;#Gen 4;#Bird;#Kemomimi;#Singing"
                rec["sanitizedFlag"] = True
        elif cn_upper == "HBP06-097":
            if not str(rec.get("tags") or "").strip():
                rec["tags"] = "#Buzz Merch"
                rec["sanitizedFlag"] = True
            if not str(rec.get("subtype") or "").strip():
                rec["subtype"] = "Tool"
                rec["sanitizedFlag"] = True
        elif cn_upper == "HBP06-085":
            if not str(rec.get("subtype") or "").strip():
                rec["subtype"] = "Item"
                rec["sanitizedFlag"] = True

    # 2) Sibling propagation sharing exact cardNumber
    by_cn: dict[str, list[dict[str, Any]]] = {}
    for rec in cleaned_records:
        if rec.get("itemCategory") != "card":
            continue
        cn = str(rec.get("cardNumber") or "").strip().upper()
        if cn:
            by_cn.setdefault(cn, []).append(rec)

    for group in by_cn.values():
        tag_counts: dict[str, int] = {}
        subtype_counts: dict[str, int] = {}
        for r in group:
            tg = str(r.get("tags") or "").strip()
            if tg:
                tag_counts[tg] = tag_counts.get(tg, 0) + 1
            if r.get("cardType") == "Support":
                st = str(r.get("subtype") or "").strip()
                if st:
                    subtype_counts[st] = subtype_counts.get(st, 0) + 1
        if tag_counts:
            winning_tags = max(
                tag_counts.keys(),
                key=lambda t: (tag_counts[t], len(_parse_tag_tokens(t)), len(t)),
            )
            for r in group:
                if not str(r.get("tags") or "").strip():
                    r["tags"] = winning_tags
                    r["sanitizedFlag"] = True
        if subtype_counts:
            winning_sub = max(subtype_counts.keys(), key=lambda s: subtype_counts[s])
            for r in group:
                if r.get("cardType") == "Support" and not str(r.get("subtype") or "").strip():
                    r["subtype"] = winning_sub
                    r["sanitizedFlag"] = True

    # 3) Holomem / Buzz Holomem base-name intersection fallback
    tag_sets_by_name: dict[str, list[list[str]]] = {}
    for rec in cleaned_records:
        if rec.get("itemCategory") != "card":
            continue
        if rec.get("cardType") not in ("Holomem", "Buzz Holomem"):
            continue
        toks = _parse_tag_tokens(rec.get("tags") or "")
        if not toks:
            continue
        base_low = _normalize_holomem_base_name(rec.get("name") or "").lower()
        if base_low:
            tag_sets_by_name.setdefault(base_low, []).append(toks)

    common_tags_by_name: dict[str, str] = {}
    for base_low, sets in tag_sets_by_name.items():
        first = sets[0]
        common = [
            tok
            for tok in first
            if all(any(o.lower() == tok.lower() for o in other) for other in sets)
        ]
        if common:
            common_tags_by_name[base_low] = ";".join(common)

    fallback_by_name = {
        "isaki riona": "#DEV_IS;#FLOW GLOW",
        "kikirara vivi": "#DEV_IS;#FLOW GLOW",
        "mizumiya su": "#DEV_IS;#FLOW GLOW",
        "lambduck": "#JP;#Gen 2;#Gen 4;#Bird;#Kemomimi;#Singing",
        "ai koyori": "#JP;#holoX;#Kemomimi",
    }

    for rec in cleaned_records:
        if rec.get("itemCategory") != "card":
            continue
        if rec.get("cardType") in ("Holomem", "Buzz Holomem") and not str(rec.get("tags") or "").strip():
            base_low = _normalize_holomem_base_name(rec.get("name") or "").lower()
            resolved = common_tags_by_name.get(base_low) or fallback_by_name.get(base_low)
            if resolved:
                rec["tags"] = resolved
                rec["sanitizedFlag"] = True

        # 4) Support subtype inference fallback
        if rec.get("cardType") == "Support" and not str(rec.get("subtype") or "").strip():
            eff_low = str(rec.get("effectText") or "").lower()
            base_name_low = _normalize_holomem_base_name(rec.get("name") or "").lower()
            if re.search(r"\bthis tool\b", eff_low):
                inferred = "Tool"
            elif re.search(r"\bthis mascot\b", eff_low):
                inferred = "Mascot"
            elif re.search(r"\bthis fan\b", eff_low):
                inferred = "Fan"
            elif re.search(r"\bthis staff\b", eff_low):
                inferred = "Staff"
            elif re.search(r"\bthis item\b", eff_low) or re.search(r"\bpc\b", base_name_low):
                inferred = "Item"
            else:
                inferred = "Event"
            rec["subtype"] = inferred
            rec["sanitizedFlag"] = True


def normalize_bloom_level(raw: str | None, card_type: str) -> str:
    val = (raw or "").strip()
    if not val:
        return ""
    low = val.lower()
    if low == "spot":
        return "Spot"
    if low == "debut":
        return "Debut"
    if low in ("1st", "2nd"):
        return low
    return val


def parse_int_field(val: str | None) -> int | None:
    if not val:
        return None
    m = re.search(r"\d+", val)
    return int(m.group(0)) if m else None


def parse_float_field(val: Any) -> float | None:
    if val is None or val == "":
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def sanitize_all() -> None:
    groups_path = RESOURCES_DIR / "groups.json"
    if not groups_path.exists():
        raise FileNotFoundError(f"Missing {groups_path}. Run --fetch-only first.")

    groups_data = json.loads(groups_path.read_text(encoding="utf-8"))
    groups = {g["groupId"]: g for g in groups_data.get("results", [])}

    edition_dirs = sorted(p for p in EDITIONS_DIR.iterdir() if p.is_dir())
    cleaned_records: list[dict[str, Any]] = []
    seen_product_ids: set[int] = set()

    stats: dict[str, Any] = {
        "editions_processed": 0,
        "total_products": 0,
        "total_cards": 0,
        "total_sealed": 0,
        "csv_rows_parsed": 0,
        "naive_csv_broken_rows": 0,
        "csv_rows_with_commas_in_text": 0,
        "csv_rows_with_newlines_in_text": 0,
        "csv_rows_with_quotes_in_text": 0,
        "descriptions_html_cleaned": 0,
        "spacing_bugs_fixed": 0,
        "typos_fixed": 0,
        "missing_card_type_inferred": 0,
        "missing_color_inferred": 0,
        "csv_vs_json_mismatches_resolved": 0,
        "duplicate_products_skipped": 0,
        "discovered_extended_keys": set(),
        "examples": [],
    }

    for ed_dir in edition_dirs:
        products_file = ed_dir / "products.json"
        prices_file = ed_dir / "prices.json"
        csv_file = ed_dir / "ProductsAndPrices.csv"

        if not products_file.exists():
            continue

        stats["editions_processed"] += 1
        products_payload = json.loads(products_file.read_text(encoding="utf-8"))
        products = products_payload.get("results", [])

        prices_by_pid: dict[int, list[dict[str, Any]]] = {}
        if prices_file.exists():
            prices_payload = json.loads(prices_file.read_text(encoding="utf-8"))
            for pr in prices_payload.get("results", []):
                pid = int(pr["productId"])
                prices_by_pid.setdefault(pid, []).append(pr)

        csv_by_pid: dict[int, list[dict[str, str]]] = {}
        if csv_file.exists():
            raw_csv_text = csv_file.read_text(encoding="utf-8", errors="replace")
            raw_lines = raw_csv_text.splitlines()
            if raw_lines:
                expected_cols = len(raw_lines[0].split(","))
                for line in raw_lines[1:]:
                    if len(line.split(",")) != expected_cols:
                        stats["naive_csv_broken_rows"] += 1

            reader = csv.DictReader(io.StringIO(raw_csv_text, newline=""))
            for row in reader:
                stats["csv_rows_parsed"] += 1
                pid_str = (row.get("productId") or "").strip()
                if not pid_str.isdigit():
                    continue
                pid = int(pid_str)
                csv_by_pid.setdefault(pid, []).append(row)

                text_blobs = [
                    v for k, v in row.items()
                    if v and (k.startswith("ext") or k in ("name", "cleanName"))
                ]
                joined = " ".join(text_blobs)
                if "," in joined:
                    stats["csv_rows_with_commas_in_text"] += 1
                if "\n" in joined or "\r" in joined:
                    stats["csv_rows_with_newlines_in_text"] += 1
                if '"' in joined:
                    stats["csv_rows_with_quotes_in_text"] += 1

        for prod in products:
            pid = int(prod["productId"])
            if pid in seen_product_ids:
                stats["duplicate_products_skipped"] += 1
                continue
            seen_product_ids.add(pid)
            stats["total_products"] += 1

            group_id = int(prod.get("groupId") or 0)
            group_meta = groups.get(group_id, {})
            group_name = group_meta.get("name", ed_dir.name)
            group_abbr = group_meta.get("abbreviation") or ""

            ext_map: dict[str, str] = {}
            for item in prod.get("extendedData") or []:
                k = str(item.get("name") or "").strip()
                v = str(item.get("value") or "").strip()
                if k:
                    ext_map[k] = v
                    stats["discovered_extended_keys"].add(k)

            csv_rows = csv_by_pid.get(pid, [])
            csv_row = csv_rows[0] if csv_rows else {}

            name = str(prod.get("name") or "").strip()
            clean_name = str(prod.get("cleanName") or name).strip()

            raw_rarity = ext_map.get("Rarity") or csv_row.get("extRarity") or ""
            raw_number = ext_map.get("Number") or csv_row.get("extNumber") or ""

            item_category = "card" if (raw_rarity or raw_number or ext_map) else "sealed"
            if item_category == "card":
                stats["total_cards"] += 1
            else:
                stats["total_sealed"] += 1

            rarity_code, rarity_name = normalize_rarity(raw_rarity, name)
            card_number = raw_number.strip()

            card_type, type_inferred = normalize_card_type(
                ext_map.get("CardType") or csv_row.get("extCardType"),
                rarity_name,
                card_number,
                ext_map,
                name,
                item_category,
            )
            if type_inferred:
                stats["missing_card_type_inferred"] += 1

            # Clean all effect text sections
            raw_oshi_stage = ext_map.get("Oshi Stage Skill") or csv_row.get("extOshiStageSkill") or ""
            raw_oshi = ext_map.get("Oshi Skill") or csv_row.get("extOshiSkill") or ""
            raw_sp_oshi = ext_map.get("SP Oshi Skill") or csv_row.get("extSPOshiSkill") or ""
            raw_keyword = ext_map.get("Keyword") or csv_row.get("extKeyword") or ""
            raw_arts1 = ext_map.get("Arts 1") or csv_row.get("extArts1") or ""
            raw_arts2 = ext_map.get("Arts 2") or csv_row.get("extArts2") or ""
            raw_special = ext_map.get("Special Rules") or csv_row.get("extSpecialRules") or ""
            raw_desc = ext_map.get("Description") or csv_row.get("extDescription") or ""

            oshi_stage_skill, f0 = clean_html_and_spacing(raw_oshi_stage)
            oshi_skill, f1 = clean_html_and_spacing(raw_oshi)
            sp_oshi_skill, f2 = clean_html_and_spacing(raw_sp_oshi)
            keyword_text, f3 = clean_html_and_spacing(raw_keyword)
            arts1, f4 = clean_html_and_spacing(raw_arts1)
            arts2, f5 = clean_html_and_spacing(raw_arts2)
            special_rules, f6 = clean_html_and_spacing(raw_special)
            description_text, f7 = clean_html_and_spacing(raw_desc)

            oshi_stage_inferred = False
            oshi_linebreak_fixed = False
            if card_type == "Oshi Holomem":
                if not oshi_stage_skill:
                    ov = OSHI_STAGE_SKILL_OVERRIDES.get(card_number)
                    if ov:
                        oshi_stage_skill = ov
                        oshi_stage_inferred = True
                oshi_stage_skill, c0 = normalize_oshi_skill_linebreaks(oshi_stage_skill)
                oshi_skill, c1 = normalize_oshi_skill_linebreaks(oshi_skill)
                sp_oshi_skill, c2 = normalize_oshi_skill_linebreaks(sp_oshi_skill)
                oshi_linebreak_fixed = bool(c0 or c1 or c2)

            all_flags = [f0, f1, f2, f3, f4, f5, f6, f7]
            had_html = any(f["had_html"] for f in all_flags)
            had_spacing_fix = any(f["had_spacing_fix"] for f in all_flags) or oshi_linebreak_fixed
            had_typo_fix = any(f["had_typo_fix"] for f in all_flags)
            had_comma = any(f["had_comma"] for f in all_flags)
            had_crlf = any(f["had_crlf"] for f in all_flags)
            had_quotes = any(f["had_quotes"] for f in all_flags)

            if had_html:
                stats["descriptions_html_cleaned"] += 1
            if had_spacing_fix:
                stats["spacing_bugs_fixed"] += 1
            if had_typo_fix:
                stats["typos_fixed"] += 1

            # Compose unified readable effectText
            effect_sections: list[str] = []
            if oshi_stage_skill:
                effect_sections.append(f"Oshi Stage Skill: {oshi_stage_skill}")
            if oshi_skill:
                effect_sections.append(f"Oshi Skill: {oshi_skill}")
            if sp_oshi_skill:
                effect_sections.append(f"SP Oshi Skill: {sp_oshi_skill}")
            if keyword_text:
                effect_sections.append(f"Keyword: {keyword_text}")
            if arts1:
                effect_sections.append(f"Arts 1: {arts1}")
            if arts2:
                effect_sections.append(f"Arts 2: {arts2}")
            if special_rules:
                effect_sections.append(f"Special Rules: {special_rules}")
            if description_text:
                effect_sections.append(description_text)

            effect_text = "\n\n".join(effect_sections)
            raw_combined = " | ".join(
                s for s in (raw_oshi_stage, raw_oshi, raw_sp_oshi, raw_keyword, raw_arts1, raw_arts2, raw_special, raw_desc) if s
            )

            # Check if CSV had truncated or differing values vs JSON
            csv_joined = " | ".join(
                s
                for s in (
                    csv_row.get("extOshiStageSkill") or "",
                    csv_row.get("extOshiSkill") or "",
                    csv_row.get("extSPOshiSkill") or "",
                    csv_row.get("extKeyword") or "",
                    csv_row.get("extArts1") or "",
                    csv_row.get("extArts2") or "",
                    csv_row.get("extSpecialRules") or "",
                    csv_row.get("extDescription") or "",
                )
                if s
            )
            if csv_joined and raw_combined and csv_joined.replace("\r\n", "\n") != raw_combined.replace("\r\n", "\n"):
                stats["csv_vs_json_mismatches_resolved"] += 1

            color, color_inferred = normalize_color(
                ext_map.get("Color") or csv_row.get("extColor"),
                card_type,
                arts1,
                arts2,
                name,
                item_category,
                card_number,
            )
            if color_inferred:
                stats["missing_color_inferred"] += 1

            bloom_level = normalize_bloom_level(
                ext_map.get("BloomLevel") or csv_row.get("extBloomLevel"),
                card_type,
            )
            subtype = (ext_map.get("Subtype") or csv_row.get("extSubtype") or "").strip()
            hp = parse_int_field(ext_map.get("HP") or csv_row.get("extHP"))
            life = parse_int_field(ext_map.get("Life") or csv_row.get("extLife"))
            baton_pass = (ext_map.get("Baton Pass") or csv_row.get("extBatonPass") or "").strip()
            tags = (ext_map.get("Tags") or csv_row.get("extTags") or "").strip()

            # Reconcile prices across Normal and Foil variants
            price_entries = prices_by_pid.get(pid, [])
            normal_price = None
            foil_price = None
            for pe in price_entries:
                sub = str(pe.get("subTypeName") or "Normal")
                if sub.lower() == "foil":
                    foil_price = pe
                elif sub.lower() == "normal":
                    normal_price = pe
                elif normal_price is None:
                    normal_price = pe

            primary_price = normal_price or foil_price or (price_entries[0] if price_entries else {})
            market_price = parse_float_field(primary_price.get("marketPrice") if primary_price else csv_row.get("marketPrice"))
            low_price = parse_float_field(primary_price.get("lowPrice") if primary_price else csv_row.get("lowPrice"))
            mid_price = parse_float_field(primary_price.get("midPrice") if primary_price else csv_row.get("midPrice"))
            high_price = parse_float_field(primary_price.get("highPrice") if primary_price else csv_row.get("highPrice"))
            direct_low_price = parse_float_field(primary_price.get("directLowPrice") if primary_price else csv_row.get("directLowPrice"))

            foil_market_price = parse_float_field(foil_price.get("marketPrice")) if foil_price else None
            foil_low_price = parse_float_field(foil_price.get("lowPrice")) if foil_price else None

            # Ensure market_price falls back to foil_market_price when only Foil exists
            if market_price is None and foil_market_price is not None:
                market_price = foil_market_price
            if low_price is None and foil_low_price is not None:
                low_price = foil_low_price

            price_subtype = str(primary_price.get("subTypeName") or "Normal") if primary_price else "Normal"
            was_sanitized = bool(had_comma or had_html or had_crlf or had_quotes or had_spacing_fix or had_typo_fix or type_inferred or color_inferred or oshi_stage_inferred)

            record = {
                "productId": pid,
                "groupId": group_id,
                "editionName": group_name,
                "editionAbbr": group_abbr,
                "name": name,
                "cleanName": clean_name,
                "imageUrl": str(prod.get("imageUrl") or "").strip(),
                "url": str(prod.get("url") or "").strip(),
                "itemCategory": item_category,
                "cardNumber": card_number,
                "rarity": rarity_code,
                "rarityName": rarity_name,
                "cardType": card_type,
                "subtype": subtype,
                "color": color,
                "bloomLevel": bloom_level,
                "hp": hp,
                "life": life,
                "batonPass": baton_pass,
                "tags": tags,
                "oshiSkill": oshi_skill,
                "spOshiSkill": sp_oshi_skill,
                "keywordText": keyword_text,
                "arts1": arts1,
                "arts2": arts2,
                "specialRules": special_rules,
                "descriptionText": description_text,
                "effectText": effect_text,
                "rawDescription": raw_combined,
                "marketPrice": market_price,
                "lowPrice": low_price,
                "midPrice": mid_price,
                "highPrice": high_price,
                "directLowPrice": direct_low_price,
                "foilMarketPrice": foil_market_price,
                "foilLowPrice": foil_low_price,
                "priceSubtype": price_subtype,
                "sanitizedFlag": was_sanitized,
                "hadCommaOrHtml": bool(had_comma or had_html),
                "modifiedOn": str(prod.get("modifiedOn") or "").strip(),
            }
            cleaned_records.append(record)

            if (had_comma or had_html or had_spacing_fix or had_typo_fix or type_inferred) and len(stats["examples"]) < 15:
                stats["examples"].append(
                    {
                        "productId": pid,
                        "name": name,
                        "cardNumber": card_number,
                        "issuesFixed": [
                            tag
                            for cond, tag in (
                                (had_comma, "comma_in_effect_text"),
                                (had_html, "html_tags_stripped"),
                                (had_crlf, "multiline_crlf_normalized"),
                                (had_quotes, "embedded_quotes_escaped"),
                                (had_spacing_fix, "missing_space_after_label"),
                                (had_typo_fix, "bracket_quote_typo_repaired"),
                                (type_inferred, "missing_card_type_inferred"),
                                (color_inferred, "missing_color_inferred"),
                            )
                            if cond
                        ],
                        "rawSnippet": raw_combined[:260],
                        "cleanedSnippet": effect_text[:260],
                    }
                )

    reconcile_catalog_records(cleaned_records)
    apply_verified(cleaned_records)
    stats["discovered_extended_keys"] = sorted(stats["discovered_extended_keys"])

    (RESOURCES_DIR / "cards_cleaned.json").write_text(
        json.dumps(cleaned_records, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    csv_fields = [
        "productId",
        "groupId",
        "editionName",
        "editionAbbr",
        "name",
        "cleanName",
        "itemCategory",
        "cardNumber",
        "rarity",
        "rarityName",
        "cardType",
        "subtype",
        "color",
        "bloomLevel",
        "hp",
        "life",
        "batonPass",
        "tags",
        "marketPrice",
        "lowPrice",
        "midPrice",
        "highPrice",
        "foilMarketPrice",
        "foilLowPrice",
        "priceSubtype",
        "effectText",
        "imageUrl",
        "url",
        "sanitizedFlag",
    ]
    with (RESOURCES_DIR / "cards_cleaned.csv").open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=csv_fields, quoting=csv.QUOTE_ALL, lineterminator="\n")
        writer.writeheader()
        for rec in cleaned_records:
            writer.writerow({k: "" if rec.get(k) is None else rec.get(k) for k in csv_fields})

    (RESOURCES_DIR / "audit_report.json").write_text(
        json.dumps(stats, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    print("Sanitization summary:")
    print(f"  Editions processed: {stats['editions_processed']}")
    print(f"  Total products: {stats['total_products']} (cards={stats['total_cards']}, sealed={stats['total_sealed']})")
    print(f"  CSV rows parsed (RFC-4180): {stats['csv_rows_parsed']}")
    print(f"  CSV lines broken under naive comma split: {stats['naive_csv_broken_rows']}")
    print(f"  CSV rows with commas in effect/text: {stats['csv_rows_with_commas_in_text']}")
    print(f"  Descriptions HTML cleaned: {stats['descriptions_html_cleaned']}")
    print(f"  Spacing bugs fixed (e.g. LIMITEDUsable): {stats['spacing_bugs_fixed']}")
    print(f"  Missing CardType inferred: {stats['missing_card_type_inferred']}")
    print(f"  Missing Color inferred: {stats['missing_color_inferred']}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch & sanitize Hololive OCG TCGCSV data.")
    parser.add_argument("--fetch-only", action="store_true", help="Only download raw JSON and CSV files to resources/")
    parser.add_argument("--sanitize-only", action="store_true", help="Only sanitize already downloaded files in resources/")
    args = parser.parse_args()

    if args.fetch_only and args.sanitize_only:
        parser.error("Cannot pass both --fetch-only and --sanitize-only")

    if not args.sanitize_only:
        fetch_all()
    if not args.fetch_only:
        sanitize_all()


if __name__ == "__main__":
    main()
