from datetime import datetime, timezone
from sqlalchemy import func
from app import db
from app.models import ConversionFactor, Mill, SupplyLot

DEFAULT_MILLS = [
    {
        "id": "MILL-01",
        "name": "Penggilingan Pak Budi",
        "wilayah": "Sidoarjo",
        "lat": -7.4478,
        "lon": 112.7183,
    },
    {
        "id": "MILL-02",
        "name": "Penggilingan Mitra 2",
        "wilayah": "Mojokerto",
        "lat": -7.4722,
        "lon": 112.4336,
    },
]

DEFAULT_FACTORS = [
    {
        "key": "rasio_sekam",
        "label": "Rasio sekam terhadap gabah",
        "value": 0.25,
        "min_value": 0.20,
        "max_value": 0.28,
        "unit": "rasio",
        "status": "obs",
        "source": "Observasi tim 2 penggilingan (25 kg / 100 kg gabah)",
        "version": 2,
    },
    {
        "key": "berat_per_karung_kg",
        "label": "Berat rata-rata per karung sekam",
        "value": 20.0,
        "min_value": 15.0,
        "max_value": 22.0,
        "unit": "kg/karung",
        "status": "obs",
        "source": "Observasi penggilingan padi (karung besar ~20 kg)",
        "version": 2,
    },
    {
        "key": "harga_karung_acuan_rp",
        "label": "Harga sekam eksisting per karung",
        "value": 6000.0,
        "min_value": 4000.0,
        "max_value": 7000.0,
        "unit": "Rp/karung",
        "status": "obs",
        "source": "Observasi tim (~Rp300/kg pada 20 kg/karung)",
        "version": 2,
    },
    {
        "key": "rendemen_briket",
        "label": "Rendemen konversi sekam ke briket",
        "value": 0.475,
        "min_value": 0.23,
        "max_value": 0.475,
        "unit": "rasio",
        "status": "ph",
        "source": "Proksi char yield Kobayashi dkk. (2019); perlu rendemen briket kering",
        "version": 2,
    },
    {
        "key": "harga_briket_per_kg_rp",
        "label": "Harga target briket per kg",
        "value": 3500.0,
        "min_value": 2500.0,
        "max_value": 5000.0,
        "unit": "Rp/kg",
        "status": "ph",
        "source": "Placeholder di bawah acuan arang kayu Rp5.000/kg",
        "version": 2,
    },
    {
        "key": "faktor_emisi",
        "label": "Faktor emisi pendekatan per kg sekam",
        "value": 1.2,
        "min_value": 0.8,
        "max_value": 1.6,
        "unit": "kg CO2e/kg",
        "status": "ph",
        "source": "Pendekatan sementara; acuan utama IPCC (2006) berbasis TJ & NCV",
        "version": 2,
    },
]

def seed_defaults() -> None:
    for m in DEFAULT_MILLS:
        if not db.session.get(Mill, m["id"]):
            db.session.add(Mill(**m))

    existing_keys = {
        row.key for row in ConversionFactor.query.filter_by(is_active=True).all()
    }
    for f in DEFAULT_FACTORS:
        if f["key"] not in existing_keys:
            db.session.add(ConversionFactor(is_active=True, **f))

    db.session.commit()


def get_active_factor_map() -> dict[str, ConversionFactor]:
    rows = ConversionFactor.query.filter_by(is_active=True).all()
    return {row.key: row for row in rows}


def calculate_supply_metrics(gabah_kg: float, kondisi: str = "Kering") -> dict:
    factors = get_active_factor_map()

    rasio_sekam = factors["rasio_sekam"].value if "rasio_sekam" in factors else 0.25
    rendemen = factors["rendemen_briket"].value if "rendemen_briket" in factors else 0.65
    harga_briket = (
        factors["harga_briket_per_kg_rp"].value
        if "harga_briket_per_kg_rp" in factors
        else 2500.0
    )
    faktor_emisi = factors["faktor_emisi"].value if "faktor_emisi" in factors else 1.2
    berat_karung = (
        factors["berat_per_karung_kg"].value
        if "berat_per_karung_kg" in factors
        else 15.0
    )

    moisture_factor = 0.9 if kondisi == "Lembap" else 1.0
    sekam_kg = round(gabah_kg * rasio_sekam, 2)
    briket_kg = round(sekam_kg * rendemen * moisture_factor, 2)
    nilai_rp = round(briket_kg * harga_briket, 2)
    emisi_kg = round(sekam_kg * faktor_emisi * moisture_factor, 2)
    karung = round(sekam_kg / berat_karung, 2) if berat_karung > 0 else 0.0

    factor_version = max(
        [row.version for row in factors.values()] or [1]
    )

    return {
        "sekam_kg": sekam_kg,
        "briket_kg": briket_kg,
        "nilai_rp": nilai_rp,
        "emisi_kg": emisi_kg,
        "karung": karung,
        "factor_version": factor_version,
    }


def generate_lot_id(reference_dt: datetime | None = None) -> str:
    dt = reference_dt or datetime.now(timezone.utc)
    prefix = f"LOT-{dt.strftime('%y%m')}-"

    existing_ids = (
        db.session.query(SupplyLot.id)
        .filter(SupplyLot.id.like(f"{prefix}%"))
        .all()
    )
    max_seq = 0
    for (lot_id,) in existing_ids:
        tail = lot_id.removeprefix(prefix)
        if tail.isdigit():
            max_seq = max(max_seq, int(tail))

    return f"{prefix}{max_seq + 1:03d}"