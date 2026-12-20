#!/usr/bin/env python3
"""Daily consolidation of pending captureFeedback docs into versioned snapshots.

Follows the same Firebase Admin pattern as sync_clp_rate_to_firestore.py.
Never modifies static/data/capture_art_index.json automatically; snapshots in
Firestore act as an auditable, reversible layer controlled by Admin.
"""

from __future__ import annotations

import argparse
import base64
import json
import re
import sys
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any

DAY_KEY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
VALID_ZONES = {"oshi", "main", "cheer"}
VALID_REGIONS = {"en", "jp"}
VALID_PASSES = {"pass1", "pass2"}
EXPECTED_DESC_BYTES = 16 * 8 * 3


def validate_feedback_doc(doc: dict[str, Any]) -> tuple[bool, str]:
    desc = doc.get("descriptor16x8")
    if not isinstance(desc, str) or not (1 <= len(desc) <= 1024):
        return False, "invalid_descriptor_length"
    try:
        raw = base64.b64decode(desc, validate=True)
    except Exception:
        return False, "invalid_base64"
    if len(raw) != EXPECTED_DESC_BYTES:
        return False, "unexpected_descriptor_bytes"
    card_num = doc.get("cardNumber")
    if not isinstance(card_num, str) or not (1 <= len(card_num.strip()) <= 32):
        return False, "invalid_card_number"
    if doc.get("zone") not in VALID_ZONES:
        return False, "invalid_zone"
    if doc.get("region") not in VALID_REGIONS:
        return False, "invalid_region"
    if doc.get("pass") not in VALID_PASSES:
        return False, "invalid_pass"
    day_key = doc.get("dayKey")
    if not isinstance(day_key, str) or not DAY_KEY_RE.match(day_key):
        return False, "invalid_day_key"
    return True, "ok"


def plan_daily_snapshots(
    pending_docs: list[tuple[str, dict[str, Any]]],
    prev_snapshot_id: str | None = None,
) -> dict[str, Any]:
    """Classify pending feedback docs into accepted/flagged/rejected per dayKey."""
    by_day: dict[str, list[tuple[str, dict[str, Any]]]] = defaultdict(list)
    for doc_id, data in pending_docs:
        dk = data.get("dayKey") if isinstance(data.get("dayKey"), str) and DAY_KEY_RE.match(data.get("dayKey")) else "unknown"
        by_day[dk].append((doc_id, data))

    snapshots: dict[str, dict[str, Any]] = {}
    doc_updates: dict[str, dict[str, Any]] = {}
    running_prev = prev_snapshot_id

    for day_key in sorted(by_day):
        seen_signatures: set[tuple[str, str, str, str]] = set()
        accepted = 0
        flagged = 0
        rejected = 0
        for doc_id, data in by_day[day_key]:
            ok, reason = validate_feedback_doc(data)
            if not ok:
                rejected += 1
                doc_updates[doc_id] = {"status": "flagged", "flagReason": reason}
                continue
            sig = (
                data["region"],
                data["zone"],
                data["cardNumber"].strip(),
                data["descriptor16x8"],
            )
            if sig in seen_signatures:
                flagged += 1
                doc_updates[doc_id] = {"status": "flagged", "flagReason": "duplicate_signature"}
                continue
            seen_signatures.add(sig)
            accepted += 1
            doc_updates[doc_id] = {"status": "consolidated", "snapshotId": day_key}

        if day_key == "unknown":
            continue

        snapshots[day_key] = {
            "version": day_key,
            "dayKey": day_key,
            "status": "active",
            "prevSnapshotId": running_prev,
            "entryCount": accepted,
            "flaggedCount": flagged,
            "rejectedCount": rejected,
            "notes": f"Consolidated {accepted} accepted, {flagged} duplicate-flagged, {rejected} invalid.",
            "createdAt": datetime.now(timezone.utc).isoformat(),
        }
        running_prev = day_key

    return {"snapshots": snapshots, "docUpdates": doc_updates}


def main() -> int:
    parser = argparse.ArgumentParser(description="Consolidate pending captureFeedback docs into daily snapshots.")
    parser.add_argument("--dry-run", action="store_true", help="Plan consolidation without writing to Firestore.")
    parser.add_argument("--project-id", default=None)
    args = parser.parse_args()

    from firebase_admin_helper import init_firestore_client

    db, project_id = init_firestore_client(project_id=args.project_id)
    pending_snaps = db.collection("captureFeedback").where("status", "==", "pending").stream()
    pending = [(s.id, s.to_dict() or {}) for s in pending_snaps]

    # Find latest active snapshot for prevSnapshotId chain
    prev_id = None
    active_snaps = (
        db.collection("captureKnowledgeSnapshots")
        .where("status", "==", "active")
        .stream()
    )
    active_ids = sorted(s.id for s in active_snaps)
    if active_ids:
        prev_id = active_ids[-1]

    plan = plan_daily_snapshots(pending, prev_snapshot_id=prev_id)
    summary = {
        "projectId": project_id,
        "dryRun": args.dry_run,
        "pendingRead": len(pending),
        "snapshotsPlanned": len(plan["snapshots"]),
        "docUpdatesPlanned": len(plan["docUpdates"]),
        "snapshots": plan["snapshots"],
    }
    print(json.dumps(summary, indent=2), flush=True)

    if args.dry_run or not plan["snapshots"]:
        return 0

    for day_key, snap_doc in plan["snapshots"].items():
        db.collection("captureKnowledgeSnapshots").document(day_key).set(snap_doc, merge=True)
    for doc_id, patch in plan["docUpdates"].items():
        db.collection("captureFeedback").document(doc_id).set(patch, merge=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
