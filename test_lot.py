import urllib.request
import json

BASE = "http://127.0.0.1:5000"

def req(method, path, payload=None):
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    headers = {"Content-Type": "application/json"} if payload is not None else {}
    r = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    with urllib.request.urlopen(r) as resp:
        return json.loads(resp.read().decode("utf-8"))

# 1. Buat 1 lot uji (2000 kg gabah)
lot = req("POST", "/api/supplies", {
    "mill_id": "MILL-01",
    "date": "2026-12-21",
    "gabah_kg": 2000,
    "kondisi": "Kering",
    "notes": "lot uji awal",
    "release": True,
})
print("CREATED LOT:", json.dumps(lot, indent=2))

# 2. Cek traceability & hash chain
trace = req("GET", f"/api/supplies/{lot['id']}/traceability")
print("TRACE:", json.dumps(trace, indent=2))

# 3. Simulasi permintaan 100 kg briket
sim = req("POST", "/api/demands/simulate", {
    "nama": "Sate Madura Pak Budi",
    "jenis": "Pedagang sate",
    "kg_briket": 100,
    "tanggal": "2026-12-22",
    "wilayah": "Sidoarjo",
    "preferred_mill_id": "MILL-01",
})
print("SIMULATE:", json.dumps(sim, indent=2))