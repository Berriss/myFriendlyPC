#!/usr/bin/env python3
"""
Fetcher and parser for Bushiroad Deck Log (EN / JP) recipes for Hololive OCG.

Usage:
  python3 scripts/fetch_decklog.py 3WACT
  python3 scripts/fetch_decklog.py https://decklog-en.bushiroad.com/view/3WACT
  python3 scripts/fetch_decklog.py 3WACT --region jp
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

DECKLOG_BASES = {
    "en": "https://decklog-en.bushiroad.com",
    "jp": "https://decklog.bushiroad.com",
}

CODE_RE = re.compile(r"^[A-Za-z0-9]{3,20}$")


def extract_code_and_region(raw_input: str, explicit_region: str | None = None) -> tuple[str, str]:
    raw = str(raw_input or "").strip()
    if not raw:
        raise ValueError("Debes ingresar un código o URL de Bushiroad Deck Log.")

    detected_region = "en"
    code = raw

    if "://" in raw or "/" in raw:
        candidate = raw if "://" in raw else f"https://{raw}"
        parsed = urllib.parse.urlparse(candidate)
        host = (parsed.hostname or "").lower()
        if host == "decklog.bushiroad.com":
            detected_region = "jp"
        elif host == "decklog-en.bushiroad.com":
            detected_region = "en"
        parts = [seg for seg in parsed.path.split("/") if seg]
        if not parts:
            raise ValueError(f"No se pudo extraer el código Deck Log desde la URL: {raw}")
        code = parts[-1]

    code = code.strip()
    if not CODE_RE.match(code):
        raise ValueError(
            f"Código Deck Log inválido '{code}'. Usa un código alfanumérico (ej. 3WACT) o una URL de view."
        )

    region = str(explicit_region or "").strip().lower()
    if region not in ("en", "jp"):
        region = detected_region

    return code, region


def _is_cheer_item(item: dict[str, Any], default_zone: str) -> bool:
    if default_zone == "cheer":
        return True
    card_num = str(item.get("card_number") or "").strip().upper()
    card_kind = str(item.get("card_kind") or "").strip().lower()
    if card_kind == "cheer" or card_num.startswith("HY"):
        return True
    return False


def _is_oshi_item(item: dict[str, Any]) -> bool:
    card_kind = str(item.get("card_kind") or "").strip().lower()
    return card_kind == "oshi" or card_kind == "oshi holomem"


def parse_decklog_payload(payload: Any, code: str, region: str) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ValueError("Respuesta inesperada desde Bushiroad Deck Log.")

    title = str(payload.get("title") or "").strip()
    raw_gtid = payload.get("game_title_id")
    game_title_id: int | None = None
    if not isinstance(raw_gtid, bool) and raw_gtid is not None:
        try:
            game_title_id = int(raw_gtid)
        except (TypeError, ValueError):
            game_title_id = None

    p_list = payload.get("p_list") if isinstance(payload.get("p_list"), list) else []
    main_list = payload.get("list") if isinstance(payload.get("list"), list) else []
    sub_list = payload.get("sub_list") if isinstance(payload.get("sub_list"), list) else []

    lines: list[dict[str, Any]] = []

    def append_raw_line(item: Any, zone_name: str) -> None:
        if not isinstance(item, dict):
            return
        cn = str(item.get("card_number") or "").strip()
        if not cn:
            return
        try:
            qty = int(item.get("num") if item.get("num") is not None else (item.get("_num") or 1))
        except (TypeError, ValueError):
            qty = 1
        if qty <= 0:
            return
        lines.append(
            {
                "zone": zone_name,
                "cardNumber": cn,
                "quantity": qty,
                "manage_id": str(item.get("manage_id") if item.get("manage_id") is not None else "").strip(),
                "rare": str(item.get("rare") or "").strip(),
                "img": str(item.get("img") or "").strip(),
            }
        )

    for item in p_list:
        append_raw_line(item, "oshi")
    for item in main_list:
        append_raw_line(item, "main")
    for item in sub_list:
        append_raw_line(item, "cheer")

    oshi_card_number = ""
    for item in p_list:
        if isinstance(item, dict):
            cn = str(item.get("card_number") or "").strip()
            if cn:
                oshi_card_number = cn
                break

    merged: dict[tuple[str, str], dict[str, Any]] = {}
    order: list[tuple[str, str]] = []

    def add_entry(item: Any, default_zone: str) -> None:
        nonlocal oshi_card_number
        if not isinstance(item, dict):
            return
        cn = str(item.get("card_number") or "").strip()
        if not cn:
            return
        if _is_oshi_item(item):
            if not oshi_card_number:
                oshi_card_number = cn
            return
        zone = "cheer" if _is_cheer_item(item, default_zone) else "main"
        try:
            qty = int(item.get("num") if item.get("num") is not None else (item.get("_num") or 1))
        except (TypeError, ValueError):
            qty = 1
        if qty <= 0:
            return
        name = str(item.get("name") or "").strip()
        key = (cn.upper(), zone)
        if key in merged:
            merged[key]["quantity"] += qty
            if not merged[key]["name"] and name:
                merged[key]["name"] = name
        else:
            merged[key] = {
                "cardNumber": cn,
                "zone": zone,
                "quantity": qty,
                "name": name,
            }
            order.append(key)

    for item in main_list:
        add_entry(item, "main")
    for item in sub_list:
        add_entry(item, "cheer")

    cards = [merged[k] for k in order]
    if not oshi_card_number and not cards:
        raise ValueError(
            f"El Deck Log '{code}' ({region.upper()}) no contiene cartas o no es público."
        )

    return {
        "code": code,
        "region": region,
        "title": title,
        "gameTitleId": game_title_id,
        "oshiCardNumber": oshi_card_number,
        "cards": cards,
        "lines": lines,
    }


def fetch_decklog(raw_input: str, region: str | None = None, timeout: int = 15) -> dict[str, Any]:
    code, resolved_region = extract_code_and_region(raw_input, region)
    base_url = DECKLOG_BASES[resolved_region]
    api_url = f"{base_url}/system/app/api/view/{code}"
    req = urllib.request.Request(
        api_url,
        data=b"",
        method="POST",
        headers={
            "Origin": base_url,
            "Referer": f"{base_url}/view/{code}",
            "Accept": "application/json",
            "User-Agent": "Mozilla/5.0 (HololiveOCGTracker/1.0)",
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw_body = resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        raise RuntimeError(
            f"Deck Log respondió HTTP {exc.code} para el código '{code}' ({resolved_region.upper()})."
        ) from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(
            f"No se pudo conectar con Bushiroad Deck Log ({resolved_region.upper()}): {exc.reason}"
        ) from exc

    try:
        payload = json.loads(raw_body)
    except json.JSONDecodeError as exc:
        raise RuntimeError("La respuesta de Deck Log no es JSON válido.") from exc

    return parse_decklog_payload(payload, code, resolved_region)


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch a Hololive OCG recipe from Bushiroad Deck Log.")
    parser.add_argument("code_or_url", help="Código Deck Log (ej. 3WACT) o URL completa")
    parser.add_argument("--region", choices=["en", "jp"], default=None, help="Región (en o jp)")
    args = parser.parse_args()

    try:
        result = fetch_decklog(args.code_or_url, region=args.region)
    except Exception as exc:  # noqa: BLE001
        print(str(exc), file=sys.stderr)
        return 1

    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
