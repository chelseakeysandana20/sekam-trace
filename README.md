# SekamTrace (frontend)
Flask + Jinja2 + Tailwind CDN + Vanilla JS + Chart.js.

    pip install -r requirements.txt
    python run.py        # buka http://127.0.0.1:5000

Halaman: `/` (Dashboard Agregasi) dan `/pasokan` (Input Pasokan & Riwayat). Data masih mock
(`USE_MOCK_DATA=true`, tersimpan di localStorage). Lihat `docs/INTEGRASI_API.md`.
Butuh internet untuk CDN (Tailwind, Chart.js, Google Fonts).
