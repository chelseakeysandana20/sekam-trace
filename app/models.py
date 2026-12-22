from datetime import datetime, timezone
from sqlalchemy import event
from app import db


def utc_now():
    return datetime.now(timezone.utc)


class Mill(db.Model):
    __tablename__ = "mills"

    id = db.Column(db.String(32), primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    wilayah = db.Column(db.String(120), nullable=False, default="")
    lat = db.Column(db.Float, nullable=True)
    lon = db.Column(db.Float, nullable=True)


class ConversionFactor(db.Model):
    __tablename__ = "conversion_factors"

    id = db.Column(db.Integer, primary_key=True)
    key = db.Column(db.String(64), nullable=False, index=True)
    label = db.Column(db.String(120), nullable=False)
    value = db.Column(db.Float, nullable=False)
    min_value = db.Column(db.Float, nullable=True)
    max_value = db.Column(db.Float, nullable=True)
    unit = db.Column(db.String(32), nullable=False)
    status = db.Column(db.String(16), nullable=False, default="lit")  # obs|lit|ph
    source = db.Column(db.String(255), nullable=False, default="")
    version = db.Column(db.Integer, nullable=False, default=1)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utc_now, nullable=False)


class SupplyLot(db.Model):
    __tablename__ = "supply_lots"

    id = db.Column(db.String(32), primary_key=True)  # LOT-YYMM-NNN
    mill_id = db.Column(db.String(32), db.ForeignKey("mills.id"), nullable=False)
    date = db.Column(db.String(10), nullable=False)  # YYYY-MM-DD
    gabah_kg = db.Column(db.Float, nullable=False)
    sekam_kg = db.Column(db.Float, nullable=False)
    stok_sekam_kg = db.Column(db.Float, nullable=False)
    briket_kg = db.Column(db.Float, nullable=False)
    nilai_rp = db.Column(db.Float, nullable=False)
    emisi_kg = db.Column(db.Float, nullable=False)
    kondisi = db.Column(db.String(16), nullable=False)  # Kering|Lembap
    notes = db.Column(db.String(200), nullable=False, default="")
    status = db.Column(db.String(16), nullable=False, default="Tercatat")
    factor_version = db.Column(db.Integer, nullable=False, default=1)
    created_at = db.Column(db.DateTime(timezone=True), default=utc_now, nullable=False)

    mill = db.relationship("Mill", backref="lots")


class Demand(db.Model):
    __tablename__ = "demands"

    id = db.Column(db.Integer, primary_key=True)
    nama = db.Column(db.String(120), nullable=False)
    jenis = db.Column(db.String(64), nullable=False)
    kg_briket = db.Column(db.Float, nullable=False)
    tanggal = db.Column(db.String(10), nullable=True)
    wilayah = db.Column(db.String(120), nullable=False, default="")
    preferred_mill_id = db.Column(db.String(32), db.ForeignKey("mills.id"), nullable=True)
    status = db.Column(db.String(32), nullable=False, default="Menunggu Persetujuan")
    stage = db.Column(db.String(16), nullable=True)  # Dipesan|Diambil|Diterima
    created_at = db.Column(db.DateTime(timezone=True), default=utc_now, nullable=False)


class Allocation(db.Model):
    __tablename__ = "allocations"

    id = db.Column(db.Integer, primary_key=True)
    demand_id = db.Column(db.Integer, db.ForeignKey("demands.id"), nullable=False)
    lot_id = db.Column(db.String(32), db.ForeignKey("supply_lots.id"), nullable=False)
    mill_id = db.Column(db.String(32), db.ForeignKey("mills.id"), nullable=False)
    sekam_kg = db.Column(db.Float, nullable=False)


class AuditLog(db.Model):
    __tablename__ = "audit_logs"

    id = db.Column(db.Integer, primary_key=True)
    seq = db.Column(db.Integer, nullable=False)
    lot_id = db.Column(db.String(32), db.ForeignKey("supply_lots.id"), nullable=False, index=True)
    event = db.Column(db.String(64), nullable=False)
    actor = db.Column(db.String(120), nullable=False, default="system")
    detail = db.Column(db.Text, nullable=False, default="{}")
    prev_hash = db.Column(db.String(64), nullable=False)
    current_hash = db.Column(db.String(64), nullable=False, unique=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utc_now, nullable=False)


def _block_mutation(mapper, connection, target):
    raise RuntimeError("audit_logs bersifat append-only: UPDATE dan DELETE dilarang.")


event.listen(AuditLog, "before_update", _block_mutation)
event.listen(AuditLog, "before_delete", _block_mutation)