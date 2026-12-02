#!/usr/bin/env python3
"""
Cache catalog card artwork features and visually match HoloArchive deck & tech images.

Usage:
  python3 scripts/match_holoarchive_cards.py --color white
  python3 scripts/match_holoarchive_cards.py --color white --overrides resources/.holoarchive_work/white/overrides.json
"""

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
from pathlib import Path
import re
import time
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import requests

ROOT = Path(__file__).resolve().parent.parent
CARDS_JSON = ROOT / "resources" / "cards_cleaned.json"
CACHE_DIR = ROOT / "resources" / ".card_art_cache"
FEATURES_NPZ = CACHE_DIR / "features_v2.npz"
WORK_ROOT = ROOT / "resources" / ".holoarchive_work"

PARALLEL_RARITIES = {"SEC", "OUR", "UR", "SR", "S", "SY", "HR"}


def l2_norm(vec: np.ndarray) -> np.ndarray:
    norm = float(np.linalg.norm(vec))
    if norm <= 1e-8:
        return vec
    return vec / norm


def znorm(arr: np.ndarray) -> np.ndarray:
    m = float(arr.mean())
    s = float(arr.std())
    return (arr - m) / (s + 1e-5)


def extract_card_features(im: Image.Image) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Return (feat_full, feat_lower, feat_cheer) unit vectors from a single card crop."""
    rgb = im.convert("RGB")
    w, h = rgb.size

    # 1) Main illustration crop (y: 13%..56%, x: 7%..89%) - trims card frame & bottom text
    crop_full = rgb.crop((int(w * 0.07), int(h * 0.13), int(w * 0.89), int(h * 0.56)))
    a_full = np.asarray(crop_full.resize((36, 26), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
    gray_f = a_full.mean(axis=2)
    gx_f = np.diff(gray_f, axis=1, prepend=gray_f[:, :1])
    gy_f = np.diff(gray_f, axis=0, prepend=gray_f[:1, :])
    feat_full = l2_norm(
        np.concatenate(
            [
                znorm(a_full).ravel() * 1.0,
                znorm(gx_f).ravel() * 0.7,
                znorm(gy_f).ravel() * 0.7,
            ]
        ).astype(np.float32)
    )

    # 2) Clean lower-art crop (y: 28%..56%, x: 8%..90%) - avoids top-left PROXY stamp & xN
    crop_low = rgb.crop((int(w * 0.08), int(h * 0.28), int(w * 0.90), int(h * 0.56)))
    a_low = np.asarray(crop_low.resize((36, 18), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
    gray_l = a_low.mean(axis=2)
    gx_l = np.diff(gray_l, axis=1, prepend=gray_l[:, :1])
    gy_l = np.diff(gray_l, axis=0, prepend=gray_l[:1, :])
    feat_lower = l2_norm(
        np.concatenate(
            [
                znorm(a_low).ravel() * 1.0,
                znorm(gx_l).ravel() * 0.7,
                znorm(gy_l).ravel() * 0.7,
            ]
        ).astype(np.float32)
    )

    # 3) Cheer & full-body region (y: 12%..76%, x: 12%..88%) - keeps Cheer orb color + emblem
    crop_ch = rgb.crop((int(w * 0.12), int(h * 0.12), int(w * 0.88), int(h * 0.76)))
    a_ch = np.asarray(crop_ch.resize((24, 30), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
    gray_c = a_ch.mean(axis=2)
    gx_c = np.diff(gray_c, axis=1, prepend=gray_c[:, :1])
    gy_c = np.diff(gray_c, axis=0, prepend=gray_c[:1, :])
    feat_cheer = l2_norm(
        np.concatenate(
            [
                znorm(a_ch).ravel() * 1.2,
                znorm(gx_c).ravel() * 0.5,
                znorm(gy_c).ravel() * 0.5,
            ]
        ).astype(np.float32)
    )

    return feat_full, feat_lower, feat_cheer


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


def ensure_catalog_cache(cards: list[dict]) -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    missing = [
        c
        for c in cards
        if c.get("imageUrl")
        and not (CACHE_DIR / f"{int(c['productId'])}.jpg").is_file()
    ]
    if not missing:
        return

    print(f"Downloading {len(missing)} missing catalog artwork images...")
    session = requests.Session()
    session.headers.update({"User-Agent": "HololiveOCGTracker/1.0"})

    def fetch_one(card):
        pid = int(card["productId"])
        dest = CACHE_DIR / f"{pid}.jpg"
        for attempt in range(3):
            try:
                r = session.get(card["imageUrl"], timeout=15)
                if r.status_code == 200 and len(r.content) > 500:
                    dest.write_bytes(r.content)
                    return True
            except Exception:
                pass
            time.sleep(0.3 * (attempt + 1))
        return False

    with ThreadPoolExecutor(max_workers=12) as pool:
        futs = [pool.submit(fetch_one, c) for c in missing]
        for fut in as_completed(futs):
            fut.result()


def load_or_build_catalog_index():
    all_cards = [
        c
        for c in json.loads(CARDS_JSON.read_text(encoding="utf-8"))
        if c.get("itemCategory") == "card"
    ]
    base_map = choose_base_card_map(all_cards)
    ensure_catalog_cache(all_cards)

    cards_indexed = []
    pids_list = []
    for c in all_cards:
        pid = int(c["productId"])
        jpg = CACHE_DIR / f"{pid}.jpg"
        if jpg.is_file():
            cards_indexed.append(c)
            pids_list.append(pid)

    need_rebuild = True
    if FEATURES_NPZ.is_file():
        npz = np.load(FEATURES_NPZ, allow_pickle=False)
        if list(npz["pids"].tolist()) == pids_list:
            F_full = npz["F_full"]
            F_low = npz["F_low"]
            F_cheer = npz["F_cheer"]
            need_rebuild = False

    if need_rebuild:
        print(f"Building visual artwork index for {len(cards_indexed)} catalog cards...")
        feats_full, feats_low, feats_cheer = [], [], []
        for c in cards_indexed:
            im = Image.open(CACHE_DIR / f"{int(c['productId'])}.jpg")
            ff, fl, fc = extract_card_features(im)
            feats_full.append(ff)
            feats_low.append(fl)
            feats_cheer.append(fc)
        F_full = np.stack(feats_full, axis=0)
        F_low = np.stack(feats_low, axis=0)
        F_cheer = np.stack(feats_cheer, axis=0)
        np.savez(
            FEATURES_NPZ,
            pids=np.array(pids_list, dtype=np.int64),
            F_full=F_full,
            F_low=F_low,
            F_cheer=F_cheer,
        )

    aliases_path = WORK_ROOT / "art_aliases.json"
    if aliases_path.is_file():
        aliases = json.loads(aliases_path.read_text(encoding="utf-8"))
        alias_full, alias_low, alias_cheer = [], [], []
        for entry in aliases:
            cn = str(entry.get("cardNumber") or "").strip().upper()
            rel_img = str(entry.get("imagePath") or "").strip()
            img_p = (ROOT / rel_img) if rel_img else None
            base_c = base_map.get(cn)
            if base_c and img_p and img_p.is_file():
                ff, fl, fc = extract_card_features(Image.open(img_p))
                alias_full.append(ff)
                alias_low.append(fl)
                alias_cheer.append(fc)
                cards_indexed.append(base_c)
        if alias_full:
            F_full = np.vstack([F_full, np.stack(alias_full, axis=0)])
            F_low = np.vstack([F_low, np.stack(alias_low, axis=0)])
            F_cheer = np.vstack([F_cheer, np.stack(alias_cheer, axis=0)])

    zone_masks = {
        "oshi": np.array([c.get("cardType") == "Oshi Holomem" for c in cards_indexed], dtype=bool),
        "main": np.array(
            [c.get("cardType") in ("Holomem", "Buzz Holomem", "Support") for c in cards_indexed],
            dtype=bool,
        ),
        "cheer": np.array([c.get("cardType") == "Cheer" for c in cards_indexed], dtype=bool),
        "all": np.ones(len(cards_indexed), dtype=bool),
    }

    return {
        "cards": cards_indexed,
        "by_pid": {int(c["productId"]): c for c in all_cards},
        "base_map": base_map,
        "F_full": F_full,
        "F_low": F_low,
        "F_cheer": F_cheer,
        "zone_masks": zone_masks,
    }


def build_digit_templates(work_dir: Path) -> dict[str, np.ndarray]:
    """Build crisp 16x22 normalized digit glyph templates from fonts + verified deck glyph crops."""
    templates: dict[str, list[np.ndarray]] = {str(d): [] for d in range(10)}

    for font_path in [
        "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/TTF/DejaVuSans.ttf",
    ]:
        if not Path(font_path).is_file():
            continue
        for size in (24, 30):
            font = ImageFont.truetype(font_path, size)
            for d in range(10):
                canvas = Image.new("L", (40, 48), 0)
                draw = ImageDraw.Draw(canvas)
                draw.text((4, 4), str(d), fill=255, font=font)
                arr = np.asarray(canvas, dtype=np.float32) / 255.0
                ys, xs = np.where(arr > 0.35)
                if len(ys) == 0:
                    continue
                crop = canvas.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
                vec = np.asarray(crop.resize((16, 22), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
                templates[str(d)].append(l2_norm(znorm(vec).ravel()))

    # Harvest exact verified pixel templates from white pilot reference decks
    decks_dir = WORK_ROOT / "white" / "decks"

    def add_pixel_sample(img_name: str, bbox: tuple[int, int, int, int], digit: str, threshold: int = 200, min_px: int = 12):
        p = decks_dir / img_name
        if not p.is_file():
            return
        arr = np.asarray(Image.open(p).convert("RGB"))
        x0, y0, x1, y1 = bbox
        sub = arr[y0:y1 + 1, x0:x1 + 1]
        mask = ((sub[:, :, 0] > threshold) & (sub[:, :, 1] > threshold) & (sub[:, :, 2] > threshold)).astype(np.float32)
        if mask.sum() < min_px:
            return
        im = Image.fromarray((mask * 255).astype(np.uint8), mode="L").resize((16, 22), Image.Resampling.BILINEAR)
        vec = np.asarray(im, dtype=np.float32) / 255.0
        templates[digit].append(l2_norm(znorm(vec).ravel()) * 1.15)

    # Exact holoDelta glyph coordinates verified visually:
    add_pixel_sample("mono_kanata.png", (133 + 40, 6 + 19, 133 + 55, 6 + 38), "7")
    add_pixel_sample("mono_kanata.png", (312 + 40, 6 + 19, 312 + 56, 6 + 38), "4")
    add_pixel_sample("mono_kanata.png", (1028 + 41, 6 + 19, 1028 + 49, 6 + 38), "1")
    add_pixel_sample("mono_kanata.png", (312 + 40, 248 + 19, 312 + 56, 248 + 38), "2")
    add_pixel_sample("mono_kanata.png", (670 + 40, 248 + 19, 670 + 56, 248 + 38), "3")
    add_pixel_sample("mono_kanata.png", (405 + 36, 830 + 11, 405 + 55, 830 + 35), "2")
    add_pixel_sample("mono_kanata.png", (405 + 60, 830 + 11, 405 + 80, 830 + 35), "0")
    add_pixel_sample("rionachiha.png", (175, 27, 191, 46), "5")
    add_pixel_sample("fubumio.png", (445, 843, 464, 867), "6")
    add_pixel_sample("mono_riona.png", (131, 19, 143, 33), "8")
    add_pixel_sample("fubuoka.png", (128, 19, 139, 33), "9")

    # Exact DeckLog white-theme glyph coordinates verified visually:
    add_pixel_sample("promise_core.png", (121, 356, 125, 369), "1", threshold=175, min_px=6)
    add_pixel_sample("promise_core.png", (110, 1067, 114, 1080), "1", threshold=175, min_px=6)
    add_pixel_sample("promise_core.png", (424, 356, 431, 369), "2", threshold=175, min_px=6)
    add_pixel_sample("promise_core.png", (272, 356, 279, 369), "3", threshold=175, min_px=6)
    add_pixel_sample("promise_core.png", (575, 356, 583, 369), "4", threshold=175, min_px=6)
    add_pixel_sample("promise_core.png", (120, 1067, 127, 1080), "6", threshold=175, min_px=6)
    add_pixel_sample("pekora_promise.png", (120, 1062, 127, 1075), "7", threshold=175, min_px=6)

    return {k: np.stack(v, axis=0) for k, v in templates.items() if v}


def find_runs(mask: np.ndarray, min_len: int) -> list[tuple[int, int]]:
    runs, start = [], None
    for i, v in enumerate(mask):
        if v and start is None:
            start = i
        elif not v and start is not None:
            if i - start >= min_len:
                runs.append((start, i - 1))
            start = None
    if start is not None and len(mask) - start >= min_len:
        runs.append((start, len(mask) - 1))
    return runs


def connected_components(mask: np.ndarray, min_area: int = 8) -> list[tuple[int, int, int, int, np.ndarray]]:
    h, w = mask.shape
    vis = np.zeros_like(mask, dtype=bool)
    comps = []
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not vis[y, x]:
                st = [(y, x)]
                vis[y, x] = True
                pts = []
                while st:
                    cy, cx = st.pop()
                    pts.append((cy, cx))
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            if dy == 0 and dx == 0:
                                continue
                            ny, nx = cy + dy, cx + dx
                            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not vis[ny, nx]:
                                vis[ny, nx] = True
                                st.append((ny, nx))
                if len(pts) >= min_area:
                    ys = [p[0] for p in pts]
                    xs = [p[1] for p in pts]
                    x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
                    sub = np.zeros((y1 - y0 + 1, x1 - x0 + 1), dtype=np.float32)
                    for py, px in pts:
                        sub[py - y0, px - x0] = 1.0
                    comps.append((x0, y0, x1, y1, sub, pts))
    comps.sort(key=lambda c: c[0])
    return comps


def classify_digit(glyph_mask: np.ndarray, digit_templates: dict[str, np.ndarray]) -> tuple[str, float]:
    bh, bw = glyph_mask.shape
    # Strong aspect ratio prior for skinny '1'
    aspect = bw / max(1, bh)
    im = Image.fromarray((glyph_mask * 255).astype(np.uint8), mode="L").resize((16, 22), Image.Resampling.BILINEAR)
    vec = l2_norm(znorm(np.asarray(im, dtype=np.float32) / 255.0).ravel())

    best_d, best_s = "1", -1.0
    for d, mat in digit_templates.items():
        scores = mat @ vec
        s = float(scores.max())
        if d == "1" and aspect < 0.48:
            s += 0.14
        elif d == "1" and aspect > 0.65:
            s -= 0.14
        if s > best_s:
            best_s = s
            best_d = d
    return best_d, best_s


def read_holodelta_quantity(
    arr: np.ndarray,
    card_bbox: tuple[int, int, int, int],
    scale: float,
    digit_templates: dict[str, np.ndarray],
) -> tuple[int, float]:
    h, w, _ = arr.shape
    cx0, cy0, cx1, _ = card_bbox
    py0 = max(0, int(cy0 - 32 * scale))
    py1 = min(h, int(cy0 + 11 * scale))
    px0 = max(0, int(cx1 - 62 * scale))
    px1 = min(w, int(cx1 + 44 * scale))
    patch = arr[py0:py1, px0:px1]
    if patch.size == 0:
        return 1, 0.0

    white = (patch[:, :, 0] > 205) & (patch[:, :, 1] > 205) & (patch[:, :, 2] > 205)
    black = (patch[:, :, 0] < 72) & (patch[:, :, 1] < 72) & (patch[:, :, 2] < 72)
    ph, pw = white.shape

    glyphs = []
    for x0, y0, x1, y1, sub, pts in connected_components(white, min_area=max(10, int(14 * scale * scale))):
        bw, bh = x1 - x0 + 1, y1 - y0 + 1
        if bh < 9 * scale or bh > 34 * scale or bw < 4 * scale or bw > 30 * scale:
            continue
        pt_set = set(pts)
        black_adj = 0
        border_tot = 0
        for cy, cx in pts:
            for dy in (-2, -1, 0, 1, 2):
                for dx in (-2, -1, 0, 1, 2):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < ph and 0 <= nx < pw and (ny, nx) not in pt_set and not white[ny, nx]:
                        border_tot += 1
                        if black[ny, nx]:
                            black_adj += 1
        if border_tot > 0 and (black_adj / border_tot) >= 0.45:
            glyphs.append((x0, y0, x1, y1, sub))

    if not glyphs:
        return 1, 0.0

    # Leftmost glyph near top-right is 'x' (shorter height and slightly lower top than digits); keep glyphs after 'x'
    max_bh = max(g[3] - g[1] + 1 for g in glyphs)
    if len(glyphs) >= 2:
        first_h = glyphs[0][3] - glyphs[0][1] + 1
        # 'x' is shorter (~72-82% of digit height) and sits further left than digits
        if first_h <= max_bh * 0.88 or glyphs[0][0] < pw * 0.34:
            digit_glyphs = glyphs[1:]
        else:
            digit_glyphs = glyphs
    else:
        digit_glyphs = glyphs

    digits = []
    confs = []
    for _, _, _, _, sub in digit_glyphs:
        d, conf = classify_digit(sub, digit_templates)
        digits.append(d)
        confs.append(conf)

    if not digits:
        return 1, 0.0
    try:
        qty = int("".join(digits))
        if qty < 1 or qty > 45:
            return 1, 0.0
        return qty, min(confs)
    except ValueError:
        return 1, 0.0


def read_decklog_quantity(
    arr: np.ndarray,
    card_bbox: tuple[int, int, int, int],
    digit_templates: dict[str, np.ndarray],
) -> tuple[int, float]:
    cx0, cy0, cx1, cy1 = card_bbox
    cw = cx1 - cx0 + 1
    ch = cy1 - cy0 + 1
    by0 = max(cy0, cy1 - int(ch * 0.20))
    by1 = cy1 - 1
    bx0 = max(cx0, cx1 - int(cw * 0.36))
    bx1 = cx1 - 1
    badge = arr[by0:by1, bx0:bx1]
    if badge.size == 0:
        return 1, 0.0

    # Isolate crisp dark rectangle box first (clamp width <= 30px so dark card border never leaks in)
    dark = badge.mean(axis=2) < 95
    dcols = find_runs(dark.mean(axis=0) > 0.35, min_len=8)
    drows = find_runs(dark.mean(axis=1) > 0.35, min_len=8)
    if dcols and drows:
        dx0, dx1 = dcols[-1]
        dx0 = max(dx0, dx1 - 29)
        dy0, dy1 = drows[-1]
        sub_b = badge[dy0:dy1 + 1, dx0:dx1 + 1]
    else:
        sub_b = badge[:, max(0, badge.shape[1] - 30):]

    white = (sub_b[:, :, 0] > 175) & (sub_b[:, :, 1] > 175) & (sub_b[:, :, 2] > 175)
    bh_tot = sub_b.shape[0]
    comps = [
        c
        for c in connected_components(white, min_area=6)
        if 8 <= (c[3] - c[1] + 1) <= 22
        and 2 <= (c[2] - c[0] + 1) <= 16
        and c[1] >= 2
        and c[3] <= bh_tot - 2
    ]
    if not comps:
        return 1, 0.0

    digits = []
    confs = []
    for _, _, _, _, sub, _ in comps:
        d, conf = classify_digit(sub, digit_templates)
        digits.append(d)
        confs.append(conf)
    try:
        qty = int("".join(digits))
        return max(1, min(45, qty)), min(confs)
    except ValueError:
        return 1, 0.0


def segment_deck_image(im: Image.Image) -> tuple[str, list[dict]]:
    """Segment Oshi, Main, Cheer cells accurately with trimmed card bboxes."""
    arr = np.asarray(im.convert("RGB"), dtype=np.int16)
    h, w, _ = arr.shape
    border = np.concatenate([arr[2, :], arr[-3, :], arr[:, 2], arr[:, -3]], axis=0)
    outer_bg = np.median(border, axis=0)
    cells: list[dict] = []

    if outer_bg.mean() > 235:
        # Bushiroad Deck Log style (white background)
        non_bg = np.max(np.abs(arr - outer_bg), axis=2) > 18
        rows = find_runs(non_bg.mean(axis=1) > 0.06, min_len=70)
        # Estimate canonical card size from full 6-col main rows
        full_widths = []
        full_heights = []
        row_cols = []
        for ry0, ry1 in rows:
            cols = find_runs(non_bg[ry0:ry1 + 1, :].mean(axis=0) > 0.20, min_len=55)
            row_cols.append((ry0, ry1, cols))
            if len(cols) >= 4:
                full_heights.append(ry1 - ry0 + 1)
                for cx0, cx1 in cols:
                    if cx1 - cx0 + 1 >= int(w * 0.10):
                        full_widths.append(cx1 - cx0 + 1)
        cw = int(np.median(full_widths)) if full_widths else int(w * 0.12)
        ch = int(np.median(full_heights)) if full_heights else int(round(cw * 1.387))

        # Canonical grid column anchors from widest rows
        x_anchors = []
        for _, _, cols in row_cols:
            if len(cols) == 6:
                # Right edge is rock-solid even when left white card margin blends into background
                x_anchors = [cx1 - cw + 1 for _, cx1 in cols]
                break
        if not x_anchors:
            x_anchors = [int(w * 0.03) + k * int(w * 0.165) for k in range(6)]

        for r_idx, (ry0, ry1, cols) in enumerate(row_cols):
            if r_idx == 0 and len(cols) == 1 and ry0 < h * 0.15:
                cx1 = cols[0][1]
                cx0 = max(0, min(cols[0][0], cx1 - cw + 1))
                cy0 = ry0
                cy1 = min(h - 1, cy0 + ch - 1)
                cells.append({"zone": "oshi", "bbox": (cx0, cy0, cx0 + cw - 1, cy1), "slot": "Oshi"})
            else:
                zone = "cheer" if ry0 > h * 0.78 else "main"
                # Snap detected horizontal activity onto canonical 6 columns
                active_cols = set()
                for c_idx, ax0 in enumerate(x_anchors):
                    ax1 = min(w - 1, ax0 + cw - 1)
                    if non_bg[ry0:min(h, ry0 + ch), max(0, ax0):ax1 + 1].mean() > 0.15:
                        active_cols.add(c_idx)
                cy0 = ry0
                cy1 = min(h - 1, cy0 + ch - 1)
                for c_idx in sorted(active_cols):
                    ax0 = max(0, x_anchors[c_idx])
                    ax1 = min(w - 1, ax0 + cw - 1)
                    cells.append(
                        {
                            "zone": zone,
                            "bbox": (ax0, cy0, ax1, cy1),
                            "slot": f"{zone}_r{r_idx}c{c_idx}",
                        }
                    )
        return "decklog_white", cells

    # holoDelta style (dark blue-gray background)
    scale = w / 1094.0
    panel_bg = np.array([46, 83, 115], dtype=np.int16)
    dark_bg = np.array([46, 61, 76], dtype=np.int16)
    non_bg = (
        (np.max(np.abs(arr - outer_bg), axis=2) > 22)
        & (np.max(np.abs(arr - panel_bg), axis=2) > 22)
        & (np.max(np.abs(arr - dark_bg), axis=2) > 22)
    )
    # Tight bright card frame / content mask ignoring dark panel/outer background
    sep_y = int(h * 0.66) + int(np.argmin(non_bg[int(h * 0.66):int(h * 0.78), :].mean(axis=1)))

    # 1) Main deck rows
    m_rows = find_runs(non_bg[:sep_y, :].mean(axis=1) > 0.10, min_len=int(h * 0.10))
    # Find canonical 6-column x intervals across middle slices of Main rows
    col_x0s_list = []
    col_widths = []
    for ry0, ry1 in m_rows:
        mid0 = ry0 + int((ry1 - ry0) * 0.22)
        mid1 = ry0 + int((ry1 - ry0) * 0.85)
        cols = find_runs(non_bg[mid0:mid1, :].mean(axis=0) > 0.45, min_len=int(w * 0.08))
        if len(cols) == 6:
            col_x0s_list.append([c[0] for c in cols])
            col_widths.extend([c[1] - c[0] + 1 for c in cols])
    if col_x0s_list:
        main_cw = int(np.median(col_widths))
        x_slots = [int(np.median([row_xs[i] for row_xs in col_x0s_list])) for i in range(6)]
    else:
        main_cw = int(158 * scale)
        x_slots = [int((20 + i * 179) * scale) for i in range(6)]
    main_ch = int(round(main_cw * 1.392))

    for r_idx, (ry0, ry1) in enumerate(m_rows):
        for c_idx, sx0 in enumerate(x_slots):
            sx1 = min(w - 1, sx0 + main_cw - 1)
            # Detect whether slot has a card by checking center body non-background OR white border pixels
            patch_mid = non_bg[ry0 + int(22 * scale):ry1 - int(8 * scale), sx0 + int(6 * scale):sx1 - int(6 * scale)]
            if patch_mid.size == 0 or patch_mid.mean() < 0.25:
                continue
            # Snap exact card top border where >65% of inner card width is active (skips overhanging xN)
            top_slice = non_bg[max(0, ry0 - int(4 * scale)):min(sep_y, ry0 + int(40 * scale)), sx0 + int(10 * scale):sx1 - int(10 * scale)]
            row_frac = top_slice.mean(axis=1)
            hits = np.where(row_frac > 0.65)[0]
            cy0 = max(0, ry0 - int(4 * scale)) + int(hits[0]) if len(hits) else ry0 + int(8 * scale)
            cy1 = min(sep_y - 1, cy0 + main_ch - 1)
            cells.append(
                {
                    "zone": "main",
                    "bbox": (sx0, cy0, sx1, cy1),
                    "slot": f"main_r{r_idx}c{c_idx}",
                }
            )

    # 2) Bottom panel: Oshi left (< 22% w / before first Cheer), Cheer right (>= 22% w) using strict inner coverage
    c_cols = find_runs(non_bg[sep_y + int(h * 0.06):, int(w * 0.22):].mean(axis=0) > 0.45, min_len=int(w * 0.08))
    max_ox = int(w * 0.22) + c_cols[0][0] - int(10 * scale) if c_cols else int(w * 0.22)
    o_rows = find_runs(non_bg[sep_y:, int(w * 0.03):min(max_ox, int(w * 0.18))].mean(axis=1) > 0.55, min_len=int(h * 0.08))
    if o_rows:
        oy0 = sep_y + o_rows[0][0]
        # Scan across the full Oshi card height so dark portraits still resolve full card width via top/bottom frame
        col_cov = non_bg[oy0:min(h, oy0 + int(315 * scale)), :max_ox].mean(axis=0)
        xs = np.where(col_cov > 0.35)[0]
        if len(xs):
            ox0, ox1 = int(xs[0]), int(xs[-1])
            oy1 = min(h - 1, oy0 + int(round((ox1 - ox0 + 1) * 1.392)) - 1)
            cells.append(
                {
                    "zone": "oshi",
                    "bbox": (ox0, oy0, ox1, oy1),
                    "slot": "oshi",
                }
            )

    for cc0, cc1 in c_cols:
        ax0 = int(w * 0.22) + cc0
        ax1 = int(w * 0.22) + cc1
        cw_c = ax1 - ax0 + 1
        cr_runs = find_runs(
            non_bg[sep_y:, ax0 + int(cw_c * 0.18):ax1 - int(cw_c * 0.18)].mean(axis=1) > 0.78,
            min_len=int(h * 0.10),
        )
        if not cr_runs:
            continue
        cy0 = sep_y + cr_runs[0][0]
        cy1 = min(h - 1, cy0 + int(round(cw_c * 1.392)) - 1)
        cells.append(
            {
                "zone": "cheer",
                "bbox": (ax0, cy0, ax1, cy1),
                "slot": f"cheer_{len([x for x in cells if x['zone'] == 'cheer'])}",
            }
        )

    return "holodelta", cells


def match_crop_against_catalog(
    crop_im: Image.Image,
    zone: str,
    idx_data: dict,
    title_hint: str = "",
) -> dict:
    ff, fl, fc = extract_card_features(crop_im)
    mask = idx_data["zone_masks"][zone]
    cards = idx_data["cards"]
    base_map = idx_data["base_map"]

    if zone == "cheer":
        sims = idx_data["F_cheer"] @ fc
    else:
        sims_f = idx_data["F_full"] @ ff
        sims_l = idx_data["F_low"] @ fl
        # Use max(full, lower) so both crisp prints and PROXY-stamped prints match strongly!
        sims = np.maximum(sims_f, sims_l * 0.98)

    masked_sims = np.where(mask, sims, -1.0)
    # Deduplicate top candidates by canonical base cardNumber so parallel printings don't eat top-k
    order = np.argsort(-masked_sims)[:20]
    by_base_cn: dict[str, tuple[float, dict, dict]] = {}
    hint_tokens = {tok for tok in re.findall(r"[a-z0-9]{3,}", title_hint.lower()) if tok not in {"set", "the", "oshi", "card", "deck", "pc"}}

    for r_i in order:
        sc = float(masked_sims[r_i])
        if sc < 0:
            break
        matched_c = cards[int(r_i)]
        cn = str(matched_c.get("cardNumber") or "").strip().upper()
        base_c = base_map.get(cn, matched_c)
        # Mild tiebreak bonus if tech title shares words with official card name
        if hint_tokens:
            name_low = (base_c.get("name") or "").lower()
            overlap = sum(1 for t in hint_tokens if t in name_low)
            if overlap:
                sc += min(0.05, 0.025 * overlap)
        prev = by_base_cn.get(cn)
        if prev is None or sc > prev[0]:
            by_base_cn[cn] = (sc, base_c, matched_c)

    ranked = sorted(by_base_cn.values(), key=lambda x: -x[0])[:5]
    if not ranked:
        return {"matched": False, "score": 0.0, "margin": 0.0, "top": []}

    top1_sc, base_c, matched_c = ranked[0]
    top2_sc = ranked[1][0] if len(ranked) > 1 else 0.0
    return {
        "matched": True,
        "productId": int(base_c["productId"]),
        "cardNumber": str(base_c.get("cardNumber") or ""),
        "name": str(base_c.get("name") or ""),
        "cardType": str(base_c.get("cardType") or ""),
        "bloomLevel": str(base_c.get("bloomLevel") or ""),
        "color": str(base_c.get("color") or ""),
        "effectText": str(base_c.get("effectText") or ""),
        "rarity": str(base_c.get("rarity") or ""),
        "matchedVariantProductId": int(matched_c["productId"]),
        "matchedVariantRarity": str(matched_c.get("rarity") or ""),
        "score": round(top1_sc, 4),
        "secondScore": round(top2_sc, 4),
        "margin": round(top1_sc - top2_sc, 4),
        "candidates": [
            {
                "productId": int(b["productId"]),
                "cardNumber": str(b.get("cardNumber") or ""),
                "name": str(b.get("name") or ""),
                "score": round(sc, 4),
            }
            for sc, b, _ in ranked[:3]
        ],
    }


def save_review_contact_sheet(deck_slug: str, cells_info: list[dict], deck_im: Image.Image, out_dir: Path, idx_data: dict) -> str | None:
    flagged = [c for c in cells_info if c.get("needs_review")]
    if not flagged:
        return None
    out_dir.mkdir(parents=True, exist_ok=True)
    tile_w, tile_h = 340, 200
    rows = len(flagged)
    canvas = Image.new("RGB", (tile_w, rows * tile_h), (24, 28, 34))
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype("/usr/share/fonts/TTF/DejaVuSans-Bold.ttf", 12)
    except Exception:
        font = ImageFont.load_default()

    for i, cell in enumerate(flagged):
        y_off = i * tile_h
        x0, y0, x1, y1 = cell["bbox"]
        crop = deck_im.crop((max(0, x0 - 4), max(0, y0 - 24), min(deck_im.width, x1 + 26), min(deck_im.height, y1 + 4)))
        crop.thumbnail((150, 185), Image.Resampling.BILINEAR)
        canvas.paste(crop, (6, y_off + 8))

        best_pid = cell.get("match", {}).get("productId")
        if best_pid and (CACHE_DIR / f"{best_pid}.jpg").is_file():
            cat_im = Image.open(CACHE_DIR / f"{best_pid}.jpg").convert("RGB")
            cat_im.thumbnail((130, 175), Image.Resampling.BILINEAR)
            canvas.paste(cat_im, (170, y_off + 20))

        lbl1 = f"{cell['slot']} qty={cell['quantity']} sc={cell['match'].get('score', 0):.3f} m={cell['match'].get('margin', 0):.3f}"
        lbl2 = f"{cell['match'].get('cardNumber', '?')} {cell['match'].get('name', '')[:22]}"
        draw.text((168, y_off + 3), lbl1, fill=(255, 220, 120), font=font)
        draw.text((6, y_off + 178), lbl2, fill=(210, 230, 255), font=font)

    dest = out_dir / f"{deck_slug}_review.png"
    canvas.save(dest)
    return str(dest.relative_to(ROOT))


def save_color_audit_sheet(
    color: str,
    decks_results: list[dict],
    manifest_decks: dict[str, dict],
    out_dir: Path,
) -> str | None:
    """Save consolidated side-by-side audit sheet for any cell < 0.80, flagged cell, or low-conf tech."""
    audit_items = []
    for d in decks_results:
        slug = d["slug"]
        for c in d["cells"]:
            sc = c["match"].get("score", 0)
            if c.get("needs_review") or c.get("status") != "matched" or sc < 0.80:
                audit_items.append(("cell", slug, d["name"], c))
        for t in d["techs"]:
            for it in t["items"]:
                if it.get("status") == "low_confidence":
                    audit_items.append(("tech", slug, t["title"], it))

    dest = out_dir / "audit_sub80.png"
    if not audit_items:
        if dest.is_file():
            dest.unlink()
        return None

    out_dir.mkdir(parents=True, exist_ok=True)
    tile_w, tile_h = 380, 210
    cols = 2
    rows = (len(audit_items) + cols - 1) // cols
    canvas = Image.new("RGB", (cols * tile_w, rows * tile_h), (24, 28, 34))
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype("/usr/share/fonts/TTF/DejaVuSans-Bold.ttf", 11)
    except Exception:
        font = ImageFont.load_default()

    for idx, (kind, slug, title, obj) in enumerate(audit_items):
        r, col = divmod(idx, cols)
        xo, yo = col * tile_w, r * tile_h
        if kind == "cell":
            dim = Image.open(ROOT / manifest_decks[slug]["deck_image"]["path"]).convert("RGB")
            x0, y0, x1, y1 = obj["bbox"]
            crop = dim.crop((max(0, x0 - 4), max(0, y0 - 16), min(dim.width, x1 + 12), min(dim.height, y1 + 4)))
            crop.thumbnail((140, 175), Image.Resampling.BILINEAR)
            canvas.paste(crop, (xo + 6, yo + 26))
            pid = obj["match"].get("productId")
            sc = obj["match"].get("score", 0)
            mg = obj["match"].get("margin", 0)
            lbl1 = f"[{slug}] {obj['slot']} q={obj['quantity']} ({obj['status']}) sc={sc:.3f} m={mg:.3f}"
            lbl2 = f"-> {obj['match'].get('cardNumber')} {str(obj['match'].get('name'))[:24]}"
        else:
            tim = Image.open(ROOT / obj["imagePath"]).convert("RGB")
            tim.thumbnail((140, 175), Image.Resampling.BILINEAR)
            canvas.paste(tim, (xo + 6, yo + 26))
            pid = obj.get("productId")
            sc = obj.get("score", 0) or 0
            mg = obj.get("margin", 0) or 0
            lbl1 = f"[TECH {slug}] {title[:26]}"
            lbl2 = f"sc={sc:.3f} m={mg:.3f} -> {obj.get('cardNumber')} {str(obj.get('name'))[:22]}"
        if pid and (CACHE_DIR / f"{pid}.jpg").is_file():
            cim = Image.open(CACHE_DIR / f"{pid}.jpg").convert("RGB")
            cim.thumbnail((140, 175), Image.Resampling.BILINEAR)
            canvas.paste(cim, (xo + 165, yo + 26))
        draw.text((xo + 6, yo + 4), lbl1, fill=(255, 220, 120), font=font)
        draw.text((xo + 6, yo + 16), lbl2, fill=(180, 230, 255), font=font)

    canvas.save(dest)
    return str(dest.relative_to(ROOT))


def process_color(color: str, overrides_path: Path | None = None) -> dict:
    work_dir = WORK_ROOT / color
    manifest = json.loads((work_dir / "manifest.json").read_text(encoding="utf-8"))
    overrides = {}
    if overrides_path and overrides_path.is_file():
        overrides = json.loads(overrides_path.read_text(encoding="utf-8"))

    idx_data = load_or_build_catalog_index()
    digit_templates = build_digit_templates(work_dir)
    review_dir = work_dir / "review"
    if review_dir.is_dir():
        for old_png in review_dir.glob("*_review.png"):
            old_png.unlink()

    results = []
    for deck in manifest["decks"]:
        slug = deck["slug"]
        deck_ov = overrides.get(slug, {})
        im_path = ROOT / deck["deck_image"]["path"]
        im = Image.open(im_path).convert("RGB")
        arr = np.asarray(im)
        scale = im.width / 1094.0

        layout, cells = segment_deck_image(im)
        matched_cells = []

        for cell in cells:
            x0, y0, x1, y1 = cell["bbox"]
            zone = cell["zone"]
            slot = cell["slot"]
            crop = im.crop((x0, y0, x1 + 1, y1 + 1))

            if zone == "oshi":
                qty, q_conf = 1, 1.0
            elif layout == "decklog_white":
                qty, q_conf = read_decklog_quantity(arr, cell["bbox"], digit_templates)
            else:
                qty, q_conf = read_holodelta_quantity(arr, cell["bbox"], scale, digit_templates)

            slot_ov = deck_ov.get("slots", {}).get(slot, {})
            if "quantity" in slot_ov:
                qty = int(slot_ov["quantity"])
                q_conf = 1.0

            match = match_crop_against_catalog(crop, zone, idx_data)
            status = "matched"
            if slot_ov.get("unreleased"):
                status = "unreleased"
                match["unreleasedLabel"] = slot_ov.get("unreleasedLabel", "JP/Set8+ unreleased")
            elif "cardNumber" in slot_ov:
                cn_ov = str(slot_ov["cardNumber"]).strip().upper()
                base_c = idx_data["base_map"].get(cn_ov)
                if base_c:
                    match.update(
                        {
                            "matched": True,
                            "productId": int(base_c["productId"]),
                            "cardNumber": str(base_c["cardNumber"]),
                            "name": str(base_c["name"]),
                            "cardType": str(base_c.get("cardType") or ""),
                            "bloomLevel": str(base_c.get("bloomLevel") or ""),
                            "color": str(base_c.get("color") or ""),
                            "effectText": str(base_c.get("effectText") or ""),
                            "rarity": str(base_c.get("rarity") or ""),
                            "override": True,
                        }
                    )

            needs_review = False
            if status == "matched" and not slot_ov:
                sc = match.get("score", 0)
                mg = match.get("margin", 0)
                high_conf_score = sc >= 0.72 or (sc >= 0.58 and mg >= 0.12)
                if not high_conf_score or mg < 0.035 or q_conf < 0.55:
                    needs_review = True

            matched_cells.append(
                {
                    "slot": slot,
                    "zone": zone,
                    "bbox": list(cell["bbox"]),
                    "quantity": qty,
                    "qtyConf": round(q_conf, 3),
                    "status": status,
                    "needs_review": needs_review,
                    "match": match,
                }
            )

        for extra_idx, ex_item in enumerate(deck_ov.get("extraCells") or []):
            ex_cn = str(ex_item.get("cardNumber") or "").strip().upper()
            ex_zone = str(ex_item.get("zone") or "cheer")
            ex_qty = int(ex_item.get("quantity") or 0)
            base_c = idx_data["base_map"].get(ex_cn)
            if base_c and ex_qty > 0:
                matched_cells.append(
                    {
                        "slot": ex_item.get("slot") or f"extra_{ex_zone}_{extra_idx}",
                        "zone": ex_zone,
                        "bbox": [0, 0, 1, 1],
                        "quantity": ex_qty,
                        "qtyConf": 1.0,
                        "status": "matched",
                        "needs_review": False,
                        "match": {
                            "matched": True,
                            "productId": int(base_c["productId"]),
                            "cardNumber": str(base_c["cardNumber"]),
                            "name": str(base_c["name"]),
                            "cardType": str(base_c.get("cardType") or ""),
                            "bloomLevel": str(base_c.get("bloomLevel") or ""),
                            "color": str(base_c.get("color") or ""),
                            "effectText": str(base_c.get("effectText") or ""),
                            "rarity": str(base_c.get("rarity") or ""),
                            "score": 1.0,
                            "margin": 1.0,
                            "override": True,
                        },
                    }
                )

        oshi_count = sum(c["quantity"] for c in matched_cells if c["zone"] == "oshi")
        main_count = sum(c["quantity"] for c in matched_cells if c["zone"] == "main")
        cheer_count = sum(c["quantity"] for c in matched_cells if c["zone"] == "cheer")

        # Mark entire deck for visual check if counts don't match 1/50/20
        counts_ok = oshi_count == 1 and main_count == 50 and cheer_count == 20
        if not counts_ok and not deck_ov.get("countsVerified"):
            for c in matched_cells:
                if c["zone"] != "oshi" and c["qtyConf"] < 0.85:
                    c["needs_review"] = True

        # Match techs
        matched_techs = []
        for t in deck["techs"]:
            t_idx = str(t["index"])
            t_ov = deck_ov.get("techs", {}).get(t_idx, {})
            resolved_imgs = []
            for img_idx, img_info in enumerate(t["images"]):
                img_path = ROOT / img_info["path"]
                t_im = Image.open(img_path).convert("RGB")
                sub_ov = t_ov.get(str(img_idx)) if isinstance(t_ov, dict) and str(img_idx) in t_ov else t_ov
                if sub_ov and sub_ov.get("unreleased"):
                    resolved_imgs.append(
                        {
                            "imagePath": img_info["path"],
                            "status": "unreleased",
                            "label": sub_ov.get("label", t["title"]),
                        }
                    )
                    continue
                if sub_ov and sub_ov.get("cardNumber"):
                    cn_ov = str(sub_ov["cardNumber"]).strip().upper()
                    base_c = idx_data["base_map"].get(cn_ov)
                    if base_c:
                        resolved_imgs.append(
                            {
                                "imagePath": img_info["path"],
                                "status": "matched",
                                "productId": int(base_c["productId"]),
                                "cardNumber": str(base_c["cardNumber"]),
                                "name": str(base_c["name"]),
                                "score": 1.0,
                                "override": True,
                            }
                        )
                        continue
                m = match_crop_against_catalog(t_im, "all", idx_data, title_hint=t["title"])
                sc_t = m.get("score", 0)
                mg_t = m.get("margin", 0)
                resolved_imgs.append(
                    {
                        "imagePath": img_info["path"],
                        "status": "matched" if (sc_t >= 0.72 or (sc_t >= 0.58 and mg_t >= 0.12)) else "low_confidence",
                        "productId": m.get("productId"),
                        "cardNumber": m.get("cardNumber"),
                        "name": m.get("name"),
                        "score": m.get("score"),
                        "margin": m.get("margin"),
                        "candidates": m.get("candidates", []),
                    }
                )
            matched_techs.append(
                {
                    "index": t["index"],
                    "title": t["title"],
                    "description_en": t["description_en"],
                    "items": resolved_imgs,
                }
            )

        review_sheet = save_review_contact_sheet(slug, matched_cells, im, review_dir, idx_data)
        has_unreleased = any(c["status"] == "unreleased" for c in matched_cells) or bool(deck_ov.get("forcePending"))
        has_flagged = any(c["needs_review"] for c in matched_cells)
        deck_status = "PENDING_REVIEW" if has_unreleased else ("READY" if (counts_ok and not has_flagged) else "NEEDS_INSPECTION")

        results.append(
            {
                "slug": slug,
                "name": deck["name"],
                "layout": layout,
                "counts": {"oshi": oshi_count, "main": main_count, "cheer": cheer_count},
                "counts_ok": counts_ok,
                "status": deck_status,
                "flagged_slots": [c["slot"] for c in matched_cells if c["needs_review"]],
                "unreleased_slots": [c for c in matched_cells if c["status"] == "unreleased"],
                "review_sheet": review_sheet,
                "cells": matched_cells,
                "techs": matched_techs,
            }
        )

    man_by_slug = {d["slug"]: d for d in manifest["decks"]}
    audit_sheet = save_color_audit_sheet(color, results, man_by_slug, review_dir)

    out_path = work_dir / "matched.json"
    out_path.write_text(
        json.dumps({"color": color, "audit_sheet": audit_sheet, "decks": results}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return {"color": color, "matched_path": str(out_path.relative_to(ROOT)), "audit_sheet": audit_sheet, "decks": results}


def main() -> None:
    parser = argparse.ArgumentParser(description="Match extracted HoloArchive cards visually against catalog")
    parser.add_argument("--color", required=True)
    parser.add_argument("--overrides", default="", help="Optional path to overrides JSON")
    args = parser.parse_args()

    ov_path = Path(args.overrides) if args.overrides else (WORK_ROOT / args.color / "overrides.json")
    res = process_color(args.color, ov_path)
    print(f"[{args.color}] Wrote {res['matched_path']}")
    for d in res["decks"]:
        c = d["counts"]
        tech_ok = sum(1 for t in d["techs"] for it in t["items"] if it["status"] == "matched")
        tech_tot = sum(len(t["items"]) for t in d["techs"])
        print(
            f"  - {d['name']:28s} | {d['layout']:13s} | {c['oshi']}/{c['main']:2d}/{c['cheer']:2d} | {d['status']:16s} | flagged={len(d['flagged_slots']):2d} | techs={tech_ok}/{tech_tot}"
        )


if __name__ == "__main__":
    main()
