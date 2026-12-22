from datetime import datetime, timezone
import hashlib
import json
from app import db
from app.models import AuditLog

GENESIS_HASH = "0" * 64


def _compute_hash(
    seq: int,
    lot_id: str,
    event_name: str,
    actor: str,
    detail: str,
    ts_iso: str,
    prev_hash: str,
) -> str:
    payload = json.dumps(
        {
            "seq": seq,
            "lot_id": lot_id,
            "event": event_name,
            "actor": actor,
            "detail": detail,
            "ts": ts_iso,
            "prev_hash": prev_hash,
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def append_audit_log(lot_id: str, event_name: str, actor: str, detail_obj: dict) -> AuditLog:
    last = (
        AuditLog.query.filter_by(lot_id=lot_id)
        .order_by(AuditLog.seq.desc())
        .first()
    )
    seq = (last.seq + 1) if last else 1
    prev_hash = last.current_hash if last else GENESIS_HASH
    detail_str = json.dumps(detail_obj, sort_keys=True, ensure_ascii=False)

    created_at = datetime.now(timezone.utc)
    ts_iso = created_at.isoformat()
    current_hash = _compute_hash(seq, lot_id, event_name, actor, detail_str, ts_iso, prev_hash)

    entry = AuditLog(
        seq=seq,
        lot_id=lot_id,
        event=event_name,
        actor=actor,
        detail=detail_str,
        prev_hash=prev_hash,
        current_hash=current_hash,
        created_at=created_at,
    )
    db.session.add(entry)
    return entry

def verify_lot_chain(lot_id: str) -> dict:
    rows = (
        AuditLog.query.filter_by(lot_id=lot_id)
        .order_by(AuditLog.seq.asc())
        .all()
    )
    if not rows:
        return {"status": "EMPTY", "checked_events": 0, "broken_seq": None}

    expected_prev = GENESIS_HASH
    for row in rows:
        if row.prev_hash != expected_prev:
            return {"status": "TAMPERED", "checked_events": len(rows), "broken_seq": row.seq}

        recomputed = _compute_hash(
            row.seq,
            row.lot_id,
            row.event,
            row.actor,
            row.detail,
            _normalize_ts_iso(row.created_at),
            row.prev_hash,
        )
        if recomputed != row.current_hash:
            return {"status": "TAMPERED", "checked_events": len(rows), "broken_seq": row.seq}

        expected_prev = row.current_hash

    return {"status": "VALID", "checked_events": len(rows), "broken_seq": None}

def _normalize_ts_iso(dt: datetime) -> str:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).isoformat()
    return dt.astimezone(timezone.utc).isoformat()