from datetime import datetime, timezone
from flask import Blueprint, jsonify, request
from app import db
from app.models import Allocation, AuditLog, ConversionFactor, Demand, Mill, SupplyLot
from app.services.audit_service import append_audit_log, verify_lot_chain
from app.services.calc_engine import (
    calculate_supply_metrics,
    generate_lot_id,
    get_active_factor_map,
)
bp = Blueprint("api", __name__)


def _error(code: str, message: str, status: int = 400, details: dict | None = None):
    return jsonify({"error": code, "message": message, "details": details or {}}), status


@bp.get("/mills")
def get_mills():
    mills = Mill.query.order_by(Mill.id.asc()).all()
    return jsonify([
        {
            "id": m.id,
            "name": m.name,
            "wilayah": m.wilayah,
            "lat": m.lat,
            "lon": m.lon,
        }
        for m in mills
    ])


@bp.get("/parameters")
def get_parameters():
    factors = ConversionFactor.query.filter_by(is_active=True).order_by(ConversionFactor.id.asc()).all()
    return jsonify([
        {
            "key": f.key,
            "label": f.label,
            "v": f.value,
            "min": f.min_value,
            "max": f.max_value,
            "unit": f.unit,
            "status": f.status,
            "source": f.source,
            "version": f.version,
        }
        for f in factors
    ])


@bp.get("/supplies")
def get_supplies():
    lots = SupplyLot.query.order_by(SupplyLot.created_at.desc()).all()
    return jsonify([
        {
            "id": lot.id,
            "mill_id": lot.mill_id,
            "mill_name": lot.mill.name if lot.mill else "",
            "wilayah": lot.mill.wilayah if lot.mill else "",
            "date": lot.date,
            "gabah_kg": lot.gabah_kg,
            "sekam_kg": lot.sekam_kg,
            "stok_sekam_kg": lot.stok_sekam_kg,
            "briket_kg": lot.briket_kg,
            "nilai_rp": lot.nilai_rp,
            "emisi_kg": lot.emisi_kg,
            "kondisi": lot.kondisi,
            "notes": lot.notes,
            "status": lot.status,
            "created_at": lot.created_at.isoformat(),
        }
        for lot in lots
    ])

@bp.get("/supplies/<lot_id>")
def get_supply_detail(lot_id: str):
    lot = db.session.get(SupplyLot, lot_id)
    if not lot:
        return _error("LOT_NOT_FOUND", f"Lot {lot_id} tidak ditemukan.", 404)

    mill = getattr(lot, "mill", None)
    tgl = getattr(lot, "date", None) or getattr(lot, "tanggal", None) or getattr(lot, "tanggal_giling", None)
    return jsonify({
        "id": lot.id,
        "mill_id": getattr(lot, "mill_id", None),
        "mill_name": getattr(mill, "name", None),
        "wilayah": getattr(mill, "wilayah", None),
        "date": tgl.isoformat() if hasattr(tgl, "isoformat") else tgl,
        "gabah_kg": getattr(lot, "gabah_kg", 0),
        "sekam_kg": getattr(lot, "sekam_kg", 0),
        "stok_sekam_kg": getattr(lot, "stok_sekam_kg", getattr(lot, "stok_tersedia_kg", 0)),
        "briket_kg": getattr(lot, "briket_kg", getattr(lot, "potensi_briket_kg", 0)),
        "nilai_rp": getattr(lot, "nilai_rp", getattr(lot, "nilai_ekonomi_rp", 0)),
        "status": getattr(lot, "status", None),
        "kondisi": getattr(lot, "kondisi", None),
        "notes": getattr(lot, "notes", getattr(lot, "catatan", None)),
    })

@bp.get("/supplies/<lot_id>/traceability")
def get_traceability(lot_id: str):
    lot = db.session.get(SupplyLot, lot_id)
    if not lot:
        return _error("LOT_NOT_FOUND", f"Lot {lot_id} tidak ditemukan.", 404)

    logs = AuditLog.query.filter_by(lot_id=lot_id).order_by(AuditLog.seq.asc()).all()
    verification = verify_lot_chain(lot_id)

    return jsonify({
        "lot_id": lot_id,
        "events": [
            {
                "seq": row.seq,
                "event": row.event,
                "actor": row.actor,
                "detail": row.detail,
                "hash": row.current_hash,
                "prev_hash": row.prev_hash,
                "ts": row.created_at.isoformat(),
            }
            for row in logs
        ],
        "verification": verification,
    })


@bp.get("/dashboard/summary")
def get_summary():
    lots = SupplyLot.query.all()
    mills_count = Mill.query.count()
    gabah_kg = sum(x.gabah_kg for x in lots)
    sekam_kg = sum(x.sekam_kg for x in lots)
    briket_kg = sum(x.briket_kg for x in lots)
    nilai_rp = sum(x.nilai_rp for x in lots)
    emisi_kg = sum(x.emisi_kg for x in lots)

    return jsonify({
        "gabah_kg": gabah_kg,
        "sekam_kg": sekam_kg,
        "karung": 0,
        "briket_kg": briket_kg,
        "stok_briket_kg": briket_kg,
        "nilai_rp": nilai_rp,
        "selisih_rp": 0,
        "emisi_kg": emisi_kg,
        "lot_count": len(lots),
        "mill_count": mills_count,
        "berat_per_karung_kg": None,
        "provenance": {
            "gabah": "obs",
            "sekam": "lit",
            "briket": "ph",
            "nilai": "ph",
            "emisi": "lit",
        },
    })


@bp.get("/dashboard/aggregation")
def get_aggregation():
    mills = Mill.query.order_by(Mill.id.asc()).all()
    result = []
    for m in mills:
        lots = SupplyLot.query.filter_by(mill_id=m.id).all()
        result.append({
            "id": m.id,
            "name": m.name,
            "wilayah": m.wilayah,
            "lot_count": len(lots),
            "sekam_kg": sum(x.sekam_kg for x in lots),
            "stok_sekam_kg": sum(x.stok_sekam_kg for x in lots),
            "stok_briket_kg": sum(x.briket_kg for x in lots),
            "nilai_sekam_rp": sum(x.nilai_rp for x in lots),
            "nilai_briket_rp": sum(x.nilai_rp for x in lots),
        })
    return jsonify({"mills": result})


@bp.get("/dashboard/activities")
def get_activities():
    logs = AuditLog.query.order_by(AuditLog.id.desc()).limit(20).all()
    return jsonify([
        {
            "id": row.id,
            "lot_id": row.lot_id,
            "event": row.event,
            "actor": row.actor,
            "ts": row.created_at.isoformat(),
        }
        for row in logs
    ])


@bp.get("/demands")
def get_demands():
    demands = Demand.query.order_by(Demand.created_at.desc()).all()
    return jsonify([
        {
            "id": d.id,
            "nama": d.nama,
            "jenis": d.jenis,
            "kg_briket": d.kg_briket,
            "tanggal": d.tanggal,
            "wilayah": d.wilayah,
            "status": d.status,
            "stage": d.stage,
            "allocations": [
                {
                    "lot_id": a.lot_id,
                    "sekam_kg": a.sekam_kg,
                }
                for a in Allocation.query.filter_by(demand_id=d.id).order_by(Allocation.id.asc()).all()
            ],
            "created_at": d.created_at.isoformat(),
        }
        for d in demands
    ])


@bp.post("/supplies")
def create_supply_stub():
    payload = request.get_json(silent=True) or {}
    mill_id = payload.get("mill_id")
    gabah_kg = float(payload.get("gabah_kg") or 0)
    if not mill_id or gabah_kg <= 0:
        return _error("INVALID_INPUT", "mill_id dan gabah_kg (> 0) wajib diisi.")

    mill = db.session.get(Mill, mill_id)
    if not mill:
        return _error("MILL_NOT_FOUND", "Penggilingan tidak ditemukan.", 404)

    kondisi = payload.get("kondisi") or "Kering"
    metrics = calculate_supply_metrics(gabah_kg, kondisi)
    lot_id = generate_lot_id()
    status = "Tersedia" if payload.get("release", True) else "Tercatat"

    lot = SupplyLot(
        id=lot_id,
        mill_id=mill_id,
        date=payload.get("date") or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        gabah_kg=gabah_kg,
        sekam_kg=metrics["sekam_kg"],
        stok_sekam_kg=metrics["sekam_kg"],
        briket_kg=metrics["briket_kg"],
        nilai_rp=metrics["nilai_rp"],
        emisi_kg=metrics["emisi_kg"],
        kondisi=kondisi,
        notes=(payload.get("notes") or "")[:200],
        status=status,
        factor_version=metrics["factor_version"],
    )
    db.session.add(lot)
    append_audit_log(
        lot_id,
        f"STATUS_{status.upper()}",
        "supplier",
        {
            "gabah_kg": gabah_kg,
            "sekam_kg": metrics["sekam_kg"],
            "briket_kg": metrics["briket_kg"],
            "factor_version": metrics["factor_version"],
        },
    )
    db.session.commit()

    return jsonify({
        "id": lot.id,
        "status": lot.status,
        "sekam_kg": lot.sekam_kg,
        "briket_kg": lot.briket_kg,
        "nilai_rp": lot.nilai_rp,
        "emisi_kg": lot.emisi_kg,
    }), 201

@bp.post("/demands/simulate")
def simulate_demand():
    payload = request.get_json(silent=True) or {}
    kg_briket = float(payload.get("kg_briket") or 0)
    if kg_briket <= 0:
        return _error("INVALID_INPUT", "kg_briket (> 0) wajib diisi.")

    wilayah = (payload.get("wilayah") or "").strip().lower()
    tanggal = (payload.get("tanggal") or "").strip()
    preferred_mill_id = payload.get("preferred_mill_id")

    factors = get_active_factor_map()
    rendemen = factors["rendemen_briket"].value if "rendemen_briket" in factors else 0.475
    sekam_needed = kg_briket / rendemen if rendemen > 0 else kg_briket

    lots = (
        SupplyLot.query.filter_by(status="Tersedia")
        .filter(SupplyLot.stok_sekam_kg > 0)
        .order_by(SupplyLot.created_at.asc())
        .all()
    )

    if preferred_mill_id:
        lots = sorted(lots, key=lambda x: (0 if x.mill_id == preferred_mill_id else 1, x.created_at))

    plan_items = []
    remaining = sekam_needed
    for lot in lots:
        if remaining <= 0:
            break
        take = min(lot.stok_sekam_kg, remaining)
        plan_items.append({"lot_id": lot.id, "mill_id": lot.mill_id, "sekam_kg": round(take, 2)})
        remaining -= take

    mills = Mill.query.order_by(Mill.id.asc()).all()
    recommendations = []
    total_stok_briket = 0.0

    for m in mills:
        mill_lots = [x for x in lots if x.mill_id == m.id]
        stok_sekam = sum(x.stok_sekam_kg for x in mill_lots)
        stok_briket = round(stok_sekam * rendemen, 2)
        total_stok_briket += stok_briket
        cukup = stok_briket >= kg_briket

        skor_stok = 60.0 if cukup else round(min(60.0, (stok_briket / kg_briket) * 60.0), 2)
        if not wilayah:
            skor_wilayah, wilayah_note = 12.5, "Wilayah kosong (skor netral)"
        elif wilayah in (m.wilayah or "").lower():
            skor_wilayah, wilayah_note = 25.0, "Wilayah cocok"
        else:
            skor_wilayah, wilayah_note = 10.0, "Beda wilayah"

        skor_jadwal, jadwal_note = (7.0, "Tanggal kosong (skor netral)") if not tanggal else (15.0, "Jadwal tersedia")
        score = round(skor_stok + skor_wilayah + skor_jadwal, 2)

        recommendations.append({
            "mill_id": m.id,
            "mill_name": m.name,
            "stok_briket_kg": stok_briket,
            "cukup": cukup,
            "score": score,
            "breakdown": {"stok": skor_stok, "wilayah": skor_wilayah, "jadwal": skor_jadwal},
            "wilayah_note": wilayah_note,
            "jadwal_note": jadwal_note,
        })

    recommendations.sort(key=lambda r: r["score"], reverse=True)
    kurang_briket = round(max(0.0, remaining * rendemen), 2)

    return jsonify({
        "recommendations": recommendations,
        "stok_total_briket_kg": round(total_stok_briket, 2),
        "plan": {
            "cukup": kurang_briket == 0,
            "kurang_briket_kg": kurang_briket,
            "items": plan_items,
        },
    })


@bp.post("/demands")
def create_demand():
    payload = request.get_json(silent=True) or {}
    nama = (payload.get("nama") or "").strip()
    jenis = (payload.get("jenis") or "Lainnya").strip()
    kg_briket = float(payload.get("kg_briket") or 0)
    if not nama or kg_briket <= 0:
        return _error("INVALID_INPUT", "nama dan kg_briket (> 0) wajib diisi.")

    preferred_mill_id = payload.get("preferred_mill_id")
    factors = get_active_factor_map()
    rendemen = factors["rendemen_briket"].value if "rendemen_briket" in factors else 0.475
    sekam_needed = kg_briket / rendemen if rendemen > 0 else kg_briket

    lots = (
        SupplyLot.query.filter_by(status="Tersedia")
        .filter(SupplyLot.stok_sekam_kg > 0)
        .order_by(SupplyLot.created_at.asc())
        .all()
    )
    if preferred_mill_id:
        lots = sorted(lots, key=lambda x: (0 if x.mill_id == preferred_mill_id else 1, x.created_at))

    demand = Demand(
        nama=nama,
        jenis=jenis,
        kg_briket=kg_briket,
        tanggal=payload.get("tanggal"),
        wilayah=(payload.get("wilayah") or "").strip(),
        preferred_mill_id=preferred_mill_id,
        status="Menunggu Persetujuan",
        stage=None,
    )
    db.session.add(demand)
    db.session.flush()

    allocations_out = []
    remaining = sekam_needed
    for lot in lots:
        if remaining <= 0:
            break
        take = min(lot.stok_sekam_kg, remaining)
        lot.stok_sekam_kg = round(lot.stok_sekam_kg - take, 2)
        if lot.stok_sekam_kg == 0:
            lot.status = "Dipesan"

        alloc = Allocation(demand_id=demand.id, lot_id=lot.id, mill_id=lot.mill_id, sekam_kg=round(take, 2))
        db.session.add(alloc)
        allocations_out.append({"lot_id": lot.id, "sekam_kg": alloc.sekam_kg})
        append_audit_log(lot.id, "ALLOCATED_TO_DEMAND", nama, {"demand_id": demand.id, "sekam_kg": alloc.sekam_kg})
        remaining -= take

    if allocations_out and remaining <= 0:
        demand.status = "Tercocok"
    elif allocations_out:
        demand.status = "Stok Kurang"

    db.session.commit()

    return jsonify({
        "id": demand.id,
        "nama": demand.nama,
        "jenis": demand.jenis,
        "kg_briket": demand.kg_briket,
        "tanggal": demand.tanggal,
        "wilayah": demand.wilayah,
        "status": demand.status,
        "stage": demand.stage,
        "allocations": allocations_out,
        "created_at": demand.created_at.isoformat(),
    }), 201