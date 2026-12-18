#!/usr/bin/env python3
"""Deterministic auxiliary EN Deck Log index generator (HOCG-006B / G1).

Reads local Qrimpuff card/product JSONs and a local catalog projection JSON,
without network calls or temporary external state, and produces a deterministic
read-only JSON index plus an optional Markdown coverage report.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
from pathlib import Path
import re
import sys
from typing import Any

SCHEMA_NAME = "hocg-decklog-en-index"
SCHEMA_VERSION = "1.0.0"
GAME_NAME = "hololive_ocg"
GAME_TITLE_ID = 8
REGION_EN = "en"
DEFAULT_QRIMPUFF_COMMIT = "ef28b1ac80953f3131756b2e94b01afd45621ac8"

BASE_RARITIES = frozenset({"C", "U", "R", "RR", "OC", "OSR"})
PARALLEL_OR_PROMO_RARITIES = frozenset({"S", "SR", "UR", "OUR", "SEC", "SY", "HR", "P"})

# Explicit catalog edition abbreviation -> canonical Qrimpuff/official expansion code.
CATALOG_EDITION_TO_EXPANSION: dict[str, str] = {
    "BP01E": "hBP01",
    "BP02E": "hBP02",
    "HBP03E": "hBP03",
    "HBP04E": "hBP04",
    "HBP05E": "hBP05",
    "HBP06E": "hBP06",
    "hBP07e": "hBP07",
    "hBP08e": "hBP08",
    "HEB01": "hEB01",
    "S01E": "hYS01",
    "SD01E": "hSD01",
    "SD02E": "hSD02",
    "SD03E": "hSD03",
    "SD04E": "hSD04",
    "SD05E": "hSD05",
    "SD06E": "hSD06",
    "SD07E": "hSD07",
    "SD012E": "hSD12",
    "SD013E": "hSD13",
    "SD14E": "hSD14",
    "SD15E": "hSD15",
    "SD16E": "hSD16",
    "SD17E": "hSD17",
    "SD18E": "hSD18",
    "SD19E": "hSD19",
    "hOCGP": "hPR",
}

FORBIDDEN_INDEX_KEYS = frozenset(
    {
        "imageUrl",
        "image_url",
        "url",
        "text",
        "effectText",
        "effect_text",
        "descriptionText",
        "description_text",
        "rawDescription",
        "raw_description",
        "oshiSkill",
        "oshi_skill",
        "spOshiSkill",
        "sp_oshi_skill",
        "arts1",
        "arts2",
        "marketPrice",
        "market_price",
        "lowPrice",
        "midPrice",
        "highPrice",
        "directLowPrice",
        "foilMarketPrice",
        "foilLowPrice",
        "purchasePrice",
        "purchase_price",
        "notes",
        "userId",
        "user_id",
        "name",
        "cleanName",
    }
)

_CARD_NUM_RE = re.compile(r"^[A-Za-z0-9-]{1,32}$")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def load_json_file(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def normalize_catalog_edition(
    edition_abbr: str,
    known_expansions: set[str] | frozenset[str] | None = None,
) -> tuple[str | None, str]:
    """Normalize a catalog edition abbreviation using the explicit mapping table.

    Returns (normalized_code, status) where status is one of:
    - "mapped_table": matched CATALOG_EDITION_TO_EXPANSION
    - "direct_canonical": already equal to a known canonical expansion key
    - "unknown": empty or unrecognized code
    """
    raw = str(edition_abbr or "").strip()
    if not raw:
        return None, "unknown"
    if raw in CATALOG_EDITION_TO_EXPANSION:
        return CATALOG_EDITION_TO_EXPANSION[raw], "mapped_table"
    if known_expansions and raw in known_expansions:
        return raw, "direct_canonical"
    return None, "unknown"


def _extract_catalog_records(raw_catalog: Any) -> list[dict[str, Any]]:
    if isinstance(raw_catalog, list):
        return [r for r in raw_catalog if isinstance(r, dict)]
    if isinstance(raw_catalog, dict):
        for key in ("items", "cards", "results"):
            if isinstance(raw_catalog.get(key), list):
                return [r for r in raw_catalog[key] if isinstance(r, dict)]
    raise ValueError("Catalog JSON must be an array or an object containing 'items'/'cards'/'results'.")


def _extract_qrimpuff_illustrations(
    raw_cards: Any,
) -> list[tuple[str, dict[str, Any]]]:
    """Return sorted (card_number_hint, illustration_dict) items from dict or list Qrimpuff format."""
    out: list[tuple[str, dict[str, Any]]] = []
    if isinstance(raw_cards, dict):
        for card_key in sorted(raw_cards.keys()):
            card_obj = raw_cards[card_key]
            if not isinstance(card_obj, dict):
                continue
            ills = card_obj.get("illustrations") or []
            if not isinstance(ills, list):
                continue
            for ill in ills:
                if isinstance(ill, dict):
                    out.append((str(card_obj.get("card_number") or card_key), ill))
        return out
    if isinstance(raw_cards, list):
        for item in raw_cards:
            if not isinstance(item, dict):
                continue
            if isinstance(item.get("illustrations"), list):
                for ill in item["illustrations"]:
                    if isinstance(ill, dict):
                        out.append((str(item.get("card_number") or ""), ill))
            else:
                out.append((str(item.get("card_number") or ""), item))
        return out
    raise ValueError("Cards JSON must be a dictionary keyed by card_number or a list.")


def _parse_int_list(raw: Any) -> list[int]:
    if not isinstance(raw, list):
        return []
    vals: list[int] = []
    for item in raw:
        if isinstance(item, bool):
            continue
        if isinstance(item, int) and item > 0:
            vals.append(item)
        elif isinstance(item, str) and item.strip().isdigit() and int(item.strip()) > 0:
            vals.append(int(item.strip()))
    return sorted(set(vals))


def _make_composite_key(card_number: str, manage_id: str) -> str:
    return f"{GAME_TITLE_ID}:{REGION_EN}:{card_number}:{manage_id}"


def _build_art_metadata(
    card_number: str,
    rarity: str,
    possible_editions: list[str],
    ill: dict[str, Any],
) -> dict[str, Any]:
    img_path_obj = ill.get("img_path")
    art_ref: str | None = None
    if isinstance(img_path_obj, dict):
        raw_ref = img_path_obj.get(REGION_EN)
        if isinstance(raw_ref, str) and raw_ref.strip():
            art_ref = raw_ref.strip()
    elif isinstance(img_path_obj, str) and img_path_obj.strip():
        art_ref = img_path_obj.strip()

    sim_raw = ill.get("similarity_index")
    sim_idx = sim_raw if isinstance(sim_raw, int) and not isinstance(sim_raw, bool) else None
    delta_raw = ill.get("delta_art_index")
    delta_idx = delta_raw if isinstance(delta_raw, int) and not isinstance(delta_raw, bool) else None

    art_group_key = f"{card_number}#sim:{sim_idx}" if sim_idx is not None else None
    if len(possible_editions) > 1:
        basis = "single_printing_shared_editions_unverified_pixel"
    elif sim_idx is not None:
        basis = "qrimpuff_similarity_index_unverified"
    else:
        basis = "no_art_group_signal"

    return {
        "ref": art_ref,
        "qrimpuffSimilarityIndex": sim_idx,
        "qrimpuffDeltaArtIndex": delta_idx,
        "artGroupKey": art_group_key,
        "artGroupVerified": False,
        "artGroupVerificationBasis": basis,
    }


def _compute_base_printing_metadata(
    card_number: str,
    rarity: str,
    sim_idx: int | None,
    en_entries: list[dict[str, Any]],
) -> dict[str, Any]:
    if rarity in BASE_RARITIES:
        return {
            "status": "already_base",
            "verified": True,
            "basis": "entry_is_base_rarity",
            "candidateManageIds": [],
            "candidateProductIds": [],
        }

    same_num_base = [
        e
        for e in en_entries
        if e["key"]["cardNumber"] == card_number
        and e["rarity"] in BASE_RARITIES
        and e["classification"] != "collision"
    ]
    if not same_num_base:
        return {
            "status": "none_in_source",
            "verified": False,
            "basis": "no_base_rarity_printing_for_card_number",
            "candidateManageIds": [],
            "candidateProductIds": [],
        }

    def _collect_ids(items: list[dict[str, Any]]) -> tuple[list[str], list[int]]:
        mids = sorted({item["key"]["manageId"] for item in items})
        pids = sorted(
            {
                cand["productId"]
                for item in items
                for cand in item["candidateProducts"]
            }
        )
        return mids, pids

    if len(same_num_base) == 1:
        mids, pids = _collect_ids(same_num_base)
        sole = same_num_base[0]
        has_single_pid = sole["resolvedProductId"] is not None
        return {
            "status": "unique_base_for_card_number" if has_single_pid else "single_base_unresolved_product",
            "verified": bool(has_single_pid),
            "basis": "sole_en_base_printing_for_card_number",
            "candidateManageIds": mids,
            "candidateProductIds": pids,
        }

    # Multiple base-rarity printings exist for this card_number (e.g. hBP05-074 C in hBP05, hSD12/13, hEB01).
    if sim_idx is not None:
        same_sim_base = [
            e
            for e in same_num_base
            if e["art"].get("qrimpuffSimilarityIndex") == sim_idx
        ]
        if len(same_sim_base) == 1:
            mids, pids = _collect_ids(same_sim_base)
            return {
                "status": "same_sim_base_unverified",
                "verified": False,
                "basis": "qrimpuff_similarity_index_requires_visual_verification",
                "candidateManageIds": mids,
                "candidateProductIds": pids,
            }
        if len(same_sim_base) > 1:
            mids, pids = _collect_ids(same_sim_base)
            return {
                "status": "ambiguous_multiple_base",
                "verified": False,
                "basis": "multiple_base_printings_share_similarity_index",
                "candidateManageIds": mids,
                "candidateProductIds": pids,
            }

    mids, pids = _collect_ids(same_num_base)
    return {
        "status": "ambiguous_multiple_base",
        "verified": False,
        "basis": "multiple_distinct_base_printings_without_verified_art_link",
        "candidateManageIds": mids,
        "candidateProductIds": pids,
    }


def _classify_en_record(
    *,
    card_number: str,
    rarity: str,
    possible_editions: list[str],
    unknown_source_editions: list[str],
    proposed_product_ids: list[int],
    catalog_nr_matches: list[dict[str, Any]],
    catalog_ed_matches: list[dict[str, Any]],
    catalog_by_pid: dict[int, dict[str, Any]],
    known_expansions: set[str],
) -> tuple[str, str, int | None, list[str]]:
    """Return (classification, reason, resolved_product_id, discrepancy_details)."""
    discrepancy_details: list[str] = []

    if not possible_editions:
        return (
            "unknown_edition",
            "missing_en_editions_in_source",
            None,
            ["source products.en is empty"],
        )

    if unknown_source_editions:
        return (
            "unknown_edition",
            "unknown_edition_code_in_source",
            None,
            [f"unknown edition code(s) in source products.en: {', '.join(unknown_source_editions)}"],
        )

    # Check proposed product IDs against catalog entries for explicit auditability
    proposed_in_catalog = [catalog_by_pid[pid] for pid in proposed_product_ids if pid in catalog_by_pid]
    for pc in proposed_in_catalog:
        pc_num = str(pc.get("cardNumber") or "").strip()
        pc_rar = str(pc.get("rarity") or "").strip()
        pc_ed, _ = normalize_catalog_edition(pc.get("editionAbbr", ""), known_expansions)
        if pc_num != card_number:
            discrepancy_details.append(f"product {pc['productId']} cardNumber '{pc_num}' != '{card_number}'")
        if pc_rar != rarity:
            discrepancy_details.append(f"product {pc['productId']} rarity '{pc_rar}' != '{rarity}'")
        if pc_ed not in possible_editions:
            discrepancy_details.append(
                f"product {pc['productId']} edition '{pc_ed or pc.get('editionAbbr')}' not in {possible_editions}"
            )

    if len(possible_editions) > 1:
        return (
            "multi_edition",
            "same_printing_spans_multiple_en_editions",
            None,
            discrepancy_details,
        )

    single_edition = possible_editions[0]

    if len(catalog_ed_matches) > 1:
        return (
            "multi_product_same_edition",
            "multiple_catalog_products_for_same_number_rarity_edition",
            None,
            discrepancy_details,
        )

    if len(catalog_ed_matches) == 1:
        matched_pid = int(catalog_ed_matches[0]["productId"])
        if len(proposed_product_ids) == 1 and proposed_product_ids[0] == matched_pid and not discrepancy_details:
            if single_edition == "hPR":
                return (
                    "unique_promo_group",
                    "verified_unique_promo_group_match",
                    matched_pid,
                    [],
                )
            return (
                "unique_edition",
                "verified_unique_edition_match",
                matched_pid,
                [],
            )
        if not proposed_product_ids:
            discrepancy_details.append("missing_proposed_tcgplayer_product_id_in_source")
        elif proposed_product_ids != [matched_pid]:
            discrepancy_details.append(
                f"proposed_product_ids {proposed_product_ids} do not uniquely match catalog product {matched_pid}"
            )
        return (
            "discrepancy",
            "proposed_id_discrepancy_against_catalog_match",
            None,
            discrepancy_details,
        )

    # Zero catalog_ed_matches
    if proposed_in_catalog or catalog_nr_matches:
        if not discrepancy_details and catalog_nr_matches:
            found_eds = sorted(
                {
                    normalize_catalog_edition(c.get("editionAbbr", ""), known_expansions)[0]
                    or str(c.get("editionAbbr") or "")
                    for c in catalog_nr_matches
                }
            )
            discrepancy_details.append(
                f"catalog has ({card_number}, {rarity}) only in edition(s) {found_eds}, expected {possible_editions}"
            )
        return (
            "discrepancy",
            "catalog_rarity_or_edition_mismatch",
            None,
            discrepancy_details,
        )

    return (
        "missing_product",
        "no_matching_product_in_catalog",
        None,
        [],
    )


def generate_decklog_en_index(
    *,
    cards_data: Any,
    products_data: Any,
    catalog_data: Any,
    cards_sha256: str = "",
    products_sha256: str = "",
    catalog_sha256: str = "",
    qrimpuff_commit: str = DEFAULT_QRIMPUFF_COMMIT,
) -> dict[str, Any]:
    """Generate the deterministic EN Deck Log index structure in memory."""
    if not isinstance(products_data, dict):
        raise ValueError("Products JSON must be an object keyed by expansion code.")

    known_expansions = set(products_data.keys())
    raw_catalog_rows = _extract_catalog_records(catalog_data)

    catalog_cards: list[dict[str, Any]] = []
    catalog_by_pid: dict[int, dict[str, Any]] = {}
    catalog_by_nr: dict[tuple[str, str], list[dict[str, Any]]] = {}
    unknown_catalog_editions: dict[str, int] = {}
    sealed_ignored_count = 0

    for row in raw_catalog_rows:
        if row.get("itemCategory") != "card":
            sealed_ignored_count += 1
            continue
        pid_raw = row.get("productId")
        if not isinstance(pid_raw, int) or isinstance(pid_raw, bool) or pid_raw <= 0:
            continue
        abbr = str(row.get("editionAbbr") or "").strip()
        norm_ed, ed_status = normalize_catalog_edition(abbr, known_expansions)
        if norm_ed is None:
            key_abbr = abbr or "<empty>"
            unknown_catalog_editions[key_abbr] = unknown_catalog_editions.get(key_abbr, 0) + 1
        enriched_row = {
            "productId": pid_raw,
            "cardNumber": str(row.get("cardNumber") or "").strip(),
            "rarity": str(row.get("rarity") or "").strip(),
            "editionAbbr": abbr,
            "normalizedEdition": norm_ed,
            "editionNormStatus": ed_status,
        }
        catalog_cards.append(enriched_row)
        catalog_by_pid[pid_raw] = enriched_row
        nr_key = (enriched_row["cardNumber"], enriched_row["rarity"])
        catalog_by_nr.setdefault(nr_key, []).append(enriched_row)

    illustrations = _extract_qrimpuff_illustrations(cards_data)

    jp_only_skipped = 0
    non_en_regions_ignored: dict[str, int] = {}
    invalid_source_records: list[dict[str, Any]] = []
    unknown_source_editions: dict[str, int] = {}

    raw_en_records: list[dict[str, Any]] = []
    composite_seen: dict[str, list[dict[str, Any]]] = {}
    manage_id_seen: dict[str, list[str]] = {}

    for card_num_hint, ill in illustrations:
        manage_obj = ill.get("manage_id")
        if not isinstance(manage_obj, dict):
            invalid_source_records.append(
                {"cardNumber": card_num_hint, "reason": "missing_manage_id_object"}
            )
            continue

        for reg_key in sorted(manage_obj.keys()):
            if reg_key != REGION_EN:
                reg_ids = manage_obj.get(reg_key)
                if isinstance(reg_ids, list) and reg_ids:
                    non_en_regions_ignored[reg_key] = non_en_regions_ignored.get(reg_key, 0) + len(reg_ids)

        en_ids_raw = manage_obj.get(REGION_EN)
        en_ids = _parse_int_list(en_ids_raw)
        if not en_ids:
            if any(k != REGION_EN and manage_obj.get(k) for k in manage_obj):
                jp_only_skipped += 1
            continue

        card_number = str(ill.get("card_number") or card_num_hint or "").strip()
        rarity = str(ill.get("rarity") or "").strip()
        if not card_number or not _CARD_NUM_RE.match(card_number) or not rarity:
            invalid_source_records.append(
                {
                    "cardNumber": card_number or card_num_hint,
                    "rarity": rarity,
                    "manageIds": [str(m) for m in en_ids],
                    "reason": "invalid_card_number_or_rarity",
                }
            )
            continue

        products_obj = ill.get("products") if isinstance(ill.get("products"), dict) else {}
        raw_possible_eds = products_obj.get(REGION_EN) or []
        possible_editions = [
            str(ed).strip()
            for ed in raw_possible_eds
            if isinstance(ed, str) and str(ed).strip()
        ]
        # Preserve order without duplicates
        possible_editions = list(dict.fromkeys(possible_editions))

        unknown_eds_for_entry: list[str] = []
        for ed in possible_editions:
            if ed not in known_expansions:
                unknown_eds_for_entry.append(ed)
                unknown_source_editions[ed] = unknown_source_editions.get(ed, 0) + 1

        proposed_pids = _parse_int_list(ill.get("tcgplayer_product_ids"))
        proposed_set = set(proposed_pids)

        nr_matches = catalog_by_nr.get((card_number, rarity), [])
        ed_matches = [
            c
            for c in nr_matches
            if c["normalizedEdition"] is not None and c["normalizedEdition"] in possible_editions
        ]
        ed_matches_sorted = sorted(
            ed_matches,
            key=lambda c: (c["normalizedEdition"] or "", c["productId"]),
        )
        candidate_products = [
            {
                "productId": c["productId"],
                "editionCode": c["normalizedEdition"],
                "catalogEditionAbbr": c["editionAbbr"],
                "rarity": c["rarity"],
                "proposedBySource": c["productId"] in proposed_set,
            }
            for c in ed_matches_sorted
        ]

        candidate_editions = sorted({c["editionCode"] for c in candidate_products if c["editionCode"]})
        missing_catalog_editions = [ed for ed in possible_editions if ed not in candidate_editions]

        art_meta = _build_art_metadata(card_number, rarity, possible_editions, ill)

        classification, reason, resolved_pid, discrepancy_details = _classify_en_record(
            card_number=card_number,
            rarity=rarity,
            possible_editions=possible_editions,
            unknown_source_editions=unknown_eds_for_entry,
            proposed_product_ids=proposed_pids,
            catalog_nr_matches=nr_matches,
            catalog_ed_matches=ed_matches_sorted,
            catalog_by_pid=catalog_by_pid,
            known_expansions=known_expansions,
        )

        for mid_int in en_ids:
            mid_str = str(mid_int)
            ckey = _make_composite_key(card_number, mid_str)
            entry = {
                "compositeKey": ckey,
                "key": {
                    "game": GAME_NAME,
                    "gameTitleId": GAME_TITLE_ID,
                    "region": REGION_EN,
                    "cardNumber": card_number,
                    "manageId": mid_str,
                },
                "rarity": rarity,
                "art": art_meta,
                "possibleEditions": possible_editions,
                "editionsWithCatalogProduct": candidate_editions,
                "editionsWithoutCatalogProduct": missing_catalog_editions,
                "unknownEditions": unknown_eds_for_entry,
                "proposedProductIds": proposed_pids,
                "candidateProducts": candidate_products,
                "resolvedProductId": resolved_pid,
                "classification": classification,
                "classificationReason": reason,
                "discrepancyDetails": discrepancy_details,
            }
            raw_en_records.append(entry)
            composite_seen.setdefault(ckey, []).append(entry)
            manage_id_seen.setdefault(mid_str, []).append(ckey)

    # Detect collisions (duplicate compositeKey OR duplicate manageId across cardNumbers) without overwriting.
    colliding_composite_keys = {k for k, v in composite_seen.items() if len(v) > 1}
    colliding_manage_ids = {
        mid for mid, keys in manage_id_seen.items() if len(set(keys)) > 1 or len(keys) > 1
    }

    collisions_report: list[dict[str, Any]] = []
    final_entries_list: list[dict[str, Any]] = []
    entries_by_composite: dict[str, dict[str, Any]] = {}

    for ckey in sorted(composite_seen.keys()):
        group = composite_seen[ckey]
        first = group[0]
        mid_str = first["key"]["manageId"]
        is_composite_dup = ckey in colliding_composite_keys
        is_manage_dup = mid_str in colliding_manage_ids

        if is_composite_dup or is_manage_dup:
            collision_reasons: list[str] = []
            if is_composite_dup:
                collision_reasons.append(f"duplicate_composite_key_count={len(group)}")
            if is_manage_dup:
                other_keys = sorted(set(manage_id_seen[mid_str]))
                collision_reasons.append(f"duplicate_manage_id_across_keys={other_keys}")

            merged_candidates: list[dict[str, Any]] = []
            seen_cand_pids: set[int] = set()
            for item in group:
                for cand in item["candidateProducts"]:
                    if cand["productId"] not in seen_cand_pids:
                        seen_cand_pids.add(cand["productId"])
                        merged_candidates.append(cand)
            merged_candidates.sort(key=lambda c: (c["editionCode"] or "", c["productId"]))

            collision_record = {
                "compositeKey": ckey,
                "manageId": mid_str,
                "cardNumber": first["key"]["cardNumber"],
                "reasons": collision_reasons,
                "occurrences": [
                    {
                        "cardNumber": item["key"]["cardNumber"],
                        "rarity": item["rarity"],
                        "artRef": item["art"]["ref"],
                        "possibleEditions": item["possibleEditions"],
                        "proposedProductIds": item["proposedProductIds"],
                    }
                    for item in group
                ],
            }
            collisions_report.append(collision_record)

            flagged_entry = {
                **first,
                "candidateProducts": merged_candidates,
                "resolvedProductId": None,
                "classification": "collision",
                "classificationReason": "duplicate_en_printing_key_collision",
                "discrepancyDetails": sorted(set(first["discrepancyDetails"] + collision_reasons)),
            }
            final_entries_list.append(flagged_entry)
            entries_by_composite[ckey] = flagged_entry
        else:
            final_entries_list.append(first)
            entries_by_composite[ckey] = first

    # Populate basePrinting metadata cleanly after all EN entries and collisions are classified.
    for entry in final_entries_list:
        entry["basePrinting"] = _compute_base_printing_metadata(
            entry["key"]["cardNumber"],
            entry["rarity"],
            entry["art"].get("qrimpuffSimilarityIndex"),
            final_entries_list,
        )

    by_manage_id: dict[str, list[str]] = {}
    for entry in final_entries_list:
        mid_str = entry["key"]["manageId"]
        by_manage_id.setdefault(mid_str, []).append(entry["compositeKey"])
    for mid_str in by_manage_id:
        by_manage_id[mid_str] = sorted(set(by_manage_id[mid_str]))

    counts_by_classification: dict[str, int] = {}
    for entry in final_entries_list:
        cat = entry["classification"]
        counts_by_classification[cat] = counts_by_classification.get(cat, 0) + 1

    set_norm_table_sorted = {
        k: CATALOG_EDITION_TO_EXPANSION[k] for k in sorted(CATALOG_EDITION_TO_EXPANSION.keys())
    }

    doc: dict[str, Any] = {
        "schema": SCHEMA_NAME,
        "schemaVersion": SCHEMA_VERSION,
        "game": GAME_NAME,
        "gameTitleId": GAME_TITLE_ID,
        "region": REGION_EN,
        "attribution": {
            "sourceName": "Qrimpuff/hocg-fan-sim-assets",
            "sourceLicense": "MIT (code); upstream card metadata redistribution terms require separate confirmation",
            "sourceCommit": qrimpuff_commit,
            "redistributionNote": "Do not commit or deploy full Qrimpuff-derived index to Hosting until redistribution terms are cleared.",
        },
        "inputs": {
            "cardsSha256": cards_sha256,
            "productsSha256": products_sha256,
            "catalogSha256": catalog_sha256,
            "catalogCardsCount": len(catalog_cards),
            "catalogSealedIgnoredCount": sealed_ignored_count,
            "expansionsCount": len(known_expansions),
        },
        "setCodeNormalization": set_norm_table_sorted,
        "stats": {
            "totalEnEntries": len(final_entries_list),
            "uniqueManageIds": len(by_manage_id),
            "countsByClassification": {
                k: counts_by_classification[k] for k in sorted(counts_by_classification.keys())
            },
            "collisionsCount": len(collisions_report),
            "resolvedUniqueCount": (
                counts_by_classification.get("unique_edition", 0)
                + counts_by_classification.get("unique_promo_group", 0)
            ),
        },
        "diagnostics": {
            "nonEnExcluded": {
                "jpOnlyIllustrationsSkipped": jp_only_skipped,
                "nonEnRegionManageIdsIgnored": {
                    k: non_en_regions_ignored[k] for k in sorted(non_en_regions_ignored.keys())
                },
            },
            "unknownCatalogEditions": {
                k: unknown_catalog_editions[k] for k in sorted(unknown_catalog_editions.keys())
            },
            "unknownSourceEditions": {
                k: unknown_source_editions[k] for k in sorted(unknown_source_editions.keys())
            },
            "invalidSourceRecords": invalid_source_records,
            "collisions": collisions_report,
        },
        "entries": {k: entries_by_composite[k] for k in sorted(entries_by_composite.keys())},
        "byManageId": {k: by_manage_id[k] for k in sorted(by_manage_id.keys())},
    }

    assert_no_forbidden_keys(doc)
    return doc


def assert_no_forbidden_keys(node: Any) -> None:
    if isinstance(node, dict):
        for k, v in node.items():
            if k in FORBIDDEN_INDEX_KEYS:
                raise AssertionError(f"Forbidden key '{k}' detected in index output.")
            assert_no_forbidden_keys(v)
    elif isinstance(node, list):
        for item in node:
            assert_no_forbidden_keys(item)


def serialize_deterministic_json(doc: dict[str, Any], *, compact: bool = False) -> bytes:
    if compact:
        text = json.dumps(doc, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    else:
        text = json.dumps(doc, ensure_ascii=False, sort_keys=True, indent=2) + "\n"
    return text.encode("utf-8")


def measure_index_sizes(doc: dict[str, Any]) -> dict[str, int]:
    pretty_bytes = serialize_deterministic_json(doc, compact=False)
    compact_bytes = serialize_deterministic_json(doc, compact=True)
    pretty_gz = gzip.compress(pretty_bytes, compresslevel=9, mtime=0)
    compact_gz = gzip.compress(compact_bytes, compresslevel=9, mtime=0)
    return {
        "prettyBytes": len(pretty_bytes),
        "prettyGzipBytes": len(pretty_gz),
        "compactBytes": len(compact_bytes),
        "compactGzipBytes": len(compact_gz),
    }


def render_coverage_markdown(doc: dict[str, Any], sizes: dict[str, int], index_sha256: str) -> str:
    stats = doc["stats"]
    counts = stats["countsByClassification"]
    diag = doc["diagnostics"]
    non_en = diag["nonEnExcluded"]
    inputs = doc["inputs"]

    lines = [
        "# Informe de Cobertura · Índice Auxiliar Deck Log EN (HOCG-006B / G1)",
        "",
        f"- Esquema: `{doc['schema']} v{doc['schemaVersion']}`",
        f"- Fuente Qrimpuff: `{doc['attribution']['sourceName']}` (`commit {doc['attribution']['sourceCommit']}`)",
        f"- SHA-256 `hocg_cards.json`: `{inputs['cardsSha256'] or 'synthetic'}`",
        f"- SHA-256 `hocg_products.json`: `{inputs['productsSha256'] or 'synthetic'}`",
        f"- SHA-256 catálogo: `{inputs['catalogSha256'] or 'synthetic'}`",
        f"- SHA-256 índice generado (JSON determinista): `{index_sha256}`",
        "",
        "## Tamaño del Índice",
        "",
        f"- JSON legible (`indent=2`): **{sizes['prettyBytes']:,} bytes** (`{sizes['prettyGzipBytes']:,} bytes` gzip nivel 9)",
        f"- JSON compacto: **{sizes['compactBytes']:,} bytes** (`{sizes['compactGzipBytes']:,} bytes` gzip nivel 9)",
        "",
        "## Totales por Clasificación",
        "",
        "| Clasificación | Cantidad |",
        "| --- | ---: |",
    ]
    for cat in sorted(counts.keys()):
        lines.append(f"| `{cat}` | {counts[cat]} |")
    lines.extend(
        [
            f"| **Total claves EN** | **{stats['totalEnEntries']}** |",
            f"| **Resueltas únicas (`unique_edition + unique_promo_group`)** | **{stats['resolvedUniqueCount']}** |",
            f"| **Colisiones** | **{stats['collisionsCount']}** |",
            "",
            "## Exclusiones y Diagnósticos",
            "",
            f"- Cartas activas en proyección de catálogo: {inputs['catalogCardsCount']} (sellados ignorados: {inputs['catalogSealedIgnoredCount']})",
            f"- Ilustraciones solo no-EN omitidas (`jpOnlyIllustrationsSkipped`): {non_en['jpOnlyIllustrationsSkipped']}",
            f"- IDs por región no-EN ignorados (`nonEnRegionManageIdsIgnored`): `{json.dumps(non_en['nonEnRegionManageIdsIgnored'], sort_keys=True)}`",
            f"- Ediciones desconocidas en catálogo: `{json.dumps(diag['unknownCatalogEditions'], sort_keys=True)}`",
            f"- Ediciones desconocidas en fuente: `{json.dumps(diag['unknownSourceEditions'], sort_keys=True)}`",
            "",
        ]
    )

    exceptions = [
        entry
        for entry in doc["entries"].values()
        if entry["classification"] not in ("unique_edition", "unique_promo_group")
    ]
    lines.append(f"## Detalle de Excepciones ({len(exceptions)})")
    lines.append("")
    lines.append("| Composite Key | Rareza | Ediciones | Propuestos | Candidatos Catálogo | Clasificación | Motivo |")
    lines.append("| --- | --- | --- | --- | --- | --- | --- |")
    for e in exceptions:
        eds = ", ".join(e["possibleEditions"]) or "—"
        prop = ", ".join(str(x) for x in e["proposedProductIds"]) or "—"
        cands = ", ".join(f"{c['productId']}({c['editionCode']})" for c in e["candidateProducts"]) or "—"
        lines.append(
            f"| `{e['compositeKey']}` | {e['rarity']} | {eds} | {prop} | {cands} | `{e['classification']}` | {e['classificationReason']} |"
        )
    lines.append("")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Genera el índice auxiliar determinista EN de Deck Log (HOCG-006B / G1) usando archivos locales."
    )
    parser.add_argument("--cards", required=True, help="Ruta local a hocg_cards.json")
    parser.add_argument("--products", required=True, help="Ruta local a hocg_products.json")
    parser.add_argument("--catalog", required=True, help="Ruta local a la proyección JSON del catálogo (p. ej. cards_cleaned.json)")
    parser.add_argument("--output", required=True, help="Ruta de salida para el JSON determinista del índice")
    parser.add_argument("--report", default="", help="Ruta opcional para el informe Markdown de cobertura")
    parser.add_argument("--compact", action="store_true", help="Serializar JSON compacto sin indentación")
    parser.add_argument(
        "--qrimpuff-commit",
        default=DEFAULT_QRIMPUFF_COMMIT,
        help="SHA de referencia del modelo/repositorio Qrimpuff utilizado",
    )
    args = parser.parse_args(argv)

    cards_path = Path(args.cards)
    products_path = Path(args.products)
    catalog_path = Path(args.catalog)
    output_path = Path(args.output)

    doc = generate_decklog_en_index(
        cards_data=load_json_file(cards_path),
        products_data=load_json_file(products_path),
        catalog_data=load_json_file(catalog_path),
        cards_sha256=sha256_file(cards_path),
        products_sha256=sha256_file(products_path),
        catalog_sha256=sha256_file(catalog_path),
        qrimpuff_commit=args.qrimpuff_commit,
    )

    payload = serialize_deterministic_json(doc, compact=args.compact)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(payload)

    index_sha256 = hashlib.sha256(payload).hexdigest()
    sizes = measure_index_sizes(doc)

    if args.report:
        report_path = Path(args.report)
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(render_coverage_markdown(doc, sizes, index_sha256), encoding="utf-8")

    summary = {
        "output": str(output_path),
        "indexSha256": index_sha256,
        "sizes": sizes,
        "stats": doc["stats"],
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
