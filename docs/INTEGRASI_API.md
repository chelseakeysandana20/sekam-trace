# Integrasi Frontend ↔ Backend (untuk Riki)

Frontend memanggil data lewat `app/static/js/data-service.js`. Saat backend siap:
1. Ubah `USE_MOCK_DATA = false`.
2. Hapus `mock-data.js` (dan `<script>`-nya di `base.html`).
3. Sesuaikan field di bawah. **Semua endpoint di bawah belum dikonfirmasi.**

| Fungsi service | Endpoint | Status |
|---|---|---|
| getSupplies / createSupply / getSupply | `GET/POST /api/supplies`, `GET /api/supplies/{id}` | Ada di rencana |
| getTraceability | `GET /api/supplies/{id}/traceability` | Ada di rencana |
| getSummary / getAggregation | `GET /api/dashboard/summary`, `/aggregation` | Ada di rencana |
| getDemands / createDemand | `GET/POST /api/demands` | Ada di rencana |
| demandAction `rematch` | `POST /api/demands/{id}/allocate` | Ada di rencana |
| getParameters | `GET /api/parameters` | **Usulan baru** |
| getMills | `GET /api/mills` | **Usulan baru** |
| simulateDemand | `POST /api/demands/simulate` (tanpa menyimpan) | **Usulan baru** |
| releaseSupply | `PATCH /api/supplies/{id}/release` | **Usulan baru** |
| demandAction `approve/reject/advance` | `POST /api/demands/{id}/approve\|reject\|advance` | **Usulan baru** |
| getActivities | `GET /api/dashboard/activities` | **Usulan baru** |

## Field JSON yang dibaca frontend (perlu disepakati)
- **Lot:** `id, mill_id, mill_name, wilayah, date (YYYY-MM-DD), gabah_kg, sekam_kg, stok_sekam_kg, briket_kg, nilai_rp, kondisi (Kering|Lembap), notes, status, created_at (ISO)`
- **Status lot:** `Tercatat | Tersedia | Dipesan | Diambil | Diterima`
- **Status permintaan:** `Menunggu Persetujuan | Tercocok | Stok Kurang | Ditolak` (+ `stage`: `Dipesan|Diambil|Diterima`). Frontend memakai ejaan "Tercocok", bukan "Tercocokkan".
- **POST /supplies:** `{mill_id, date, gabah_kg, kondisi, notes, release}` → lot.
- **Permintaan:** `id, nama, jenis, kg_briket, tanggal, wilayah, status, stage, allocations[{lot_id, sekam_kg}], created_at`
- **Parameter:** `[{key, label, v, unit, status: obs|lit|ph, source}]`; key: `rasio_sekam, harga_karung_acuan_rp, berat_per_karung_kg, rendemen_briket, harga_briket_per_kg_rp, faktor_emisi`
- **Summary:** `gabah_kg, sekam_kg, karung, briket_kg, stok_briket_kg, nilai_rp, selisih_rp, emisi_kg, lot_count, mill_count, berat_per_karung_kg, provenance{gabah,sekam,briket,nilai,emisi}`
- **Aggregation:** `{mills:[{id,name,wilayah,lot_count,sekam_kg,stok_sekam_kg,stok_briket_kg,nilai_sekam_rp,nilai_briket_rp}]}`
- **Simulate:** `{recommendations:[{mill_id,mill_name,stok_briket_kg,cukup,score,breakdown{stok,wilayah,jadwal},wilayah_note,jadwal_note}], stok_total_briket_kg, plan{cukup,kurang_briket_kg,items[{lot_id,mill_id,sekam_kg}]}}`
- **Traceability:** `{lot_id, events:[{seq,event,actor,ts,detail,hash}], verification}`. Jika `hash` kosong, UI menampilkan peringatan bahwa hash belum tersedia.
- **Error:** UI membaca `message` atau `error` dari body non-2xx. Mohon sepakati format baku.

## Butuh keputusan backend
1. Nilai netral skor: mock memberi 12,5 poin bila wilayah penggilingan kosong dan 7 poin bila tanggal kosong.
2. FIFO memakai `created_at` (waktu pencatatan); penggilingan pilihan pembeli didahulukan.
3. Lot ID: mock memakai `LOT-YYMM-NNN` dengan counter global. Backend harus menjamin keunikan.
4. Pratinjau di form (`supply.js → preview()`) menghitung estimasi sementara dari parameter. Nilai resmi dari backend.
