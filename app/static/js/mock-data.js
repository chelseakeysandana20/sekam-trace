/* =====================================================================
 * MOCK BACKEND (sementara). HAPUS / NONAKTIFKAN saat API Flask siap.
 * Meniru kontrak API agar UI tidak perlu diubah. Semua perhitungan resmi,
 * Lot ID, FIFO, dan hash adalah tanggung jawab backend (Riki).
 * Data disimpan di localStorage agar Dashboard & Input Pasokan berbagi
 * SATU sumber data. Semua angka adalah data demonstrasi.
 * ===================================================================== */
(function () {
  const KEY = 'sekamtrace.mock.v1';
  const r2 = x => Math.round(x * 100) / 100;
  const norm = s => String(s || '').toLowerCase().trim();

  // status: obs = Observasi awal, lit = Asumsi literatur, ph = Placeholder
  const DEF_CFG = {
    rasio_sekam: { v: 0.25, label: 'Rasio sekam terhadap gabah', unit: '× berat gabah', status: 'obs', source: 'Observasi awal: 25% atau 250 kg per ton gabah' },
    harga_karung_acuan_rp: { v: 2500, label: 'Harga acuan sekam saat ini', unit: 'Rp / karung', status: 'obs', source: 'Observasi awal: rentang Rp2.000–Rp3.000 per karung besar' },
    berat_per_karung_kg: { v: 25, label: 'Berat sekam per karung', unit: 'kg / karung', status: 'ph', source: 'Placeholder, menunggu data lapangan' },
    rendemen_briket: { v: 0.7, label: 'Rendemen sekam ke briket', unit: '× berat sekam', status: 'ph', source: 'Placeholder, menunggu literatur' },
    harga_briket_per_kg_rp: { v: 4000, label: 'Harga jual briket', unit: 'Rp / kg', status: 'ph', source: 'Placeholder, menunggu data harga' },
    faktor_emisi: { v: 0.5, label: 'Faktor emisi yang dihindari', unit: 'kg CO₂e / kg briket', status: 'ph', source: 'Placeholder, menunggu literatur' }
  };
  const MILLS = [
    { id: 1, name: 'Penggilingan 1', wilayah: 'Sidoarjo' },
    { id: 2, name: 'Penggilingan 2', wilayah: '' }
  ];

  let S;
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));
  const cfg = k => S.cfg[k].v;
  const mill = id => MILLS.find(m => m.id === +id);
  const ts = (d, h, m) => new Date(`2026-12-${d}T${h}:${m}:00+07:00`).toISOString();

  function calc(sekam) {
    const karung = sekam / cfg('berat_per_karung_kg');
    const briket = sekam * cfg('rendemen_briket');
    const nilaiLama = karung * cfg('harga_karung_acuan_rp');
    const nilaiBriket = briket * cfg('harga_briket_per_kg_rp');
    return { sekam, karung, briket, nilaiLama, nilaiBriket, selisih: nilaiBriket - nilaiLama, emisi: briket * cfg('faktor_emisi') };
  }
  function ev(lot, event, actor, when, detail) { lot.events.push({ event, actor, ts: when, detail: detail || '', hash: null }); }
  function act(type, text, when, ref) { S.acts.unshift({ type, text, ts: when, ref }); S.acts = S.acts.slice(0, 30); }

  function mkLot(o) {
    const id = `LOT-${o.date.slice(2, 4)}${o.date.slice(5, 7)}-${String(++S.n.lot).padStart(3, '0')}`;
    const sekam = r2(o.gabah * cfg('rasio_sekam'));
    const lot = { id, mill: +o.mill, date: o.date, gabah: o.gabah, sekam, stok: sekam, kondisi: o.kondisi, notes: o.notes || '', released: false, created: o.ts, events: [] };
    S.lots.push(lot);
    ev(lot, 'Produksi Dicatat', 'Pemilik ' + mill(o.mill).name, o.ts, `${o.gabah} kg gabah → ${sekam} kg sekam`);
    act('pasokan', `${fmtKg(o.gabah)} gabah dicatat di ${mill(o.mill).name}. Lot ${id} dibuat.`, o.ts, id);
    if (o.release) release(lot, o.ts, true);
    return lot;
  }
  const fmtKg = n => Number(n).toLocaleString('id-ID') + ' kg';
  function release(lot, when, quiet) {
    if (lot.released) return;
    lot.released = true;
    ev(lot, 'Lot Tersedia', 'Pemilik ' + mill(lot.mill).name, when, `Stok sekam ${lot.stok} kg`);
    if (!quiet) act('status', `Lot ${lot.id} dirilis dan tersedia untuk pembeli.`, when, lot.id);
  }
  function lotStatus(l) {
    if (!l.released) return 'Tercatat';
    if (l.stok > 0.005) return 'Tersedia';
    const al = S.reqs.filter(r => r.status === 'Tercocok' && r.allocs.some(a => a.lot === l.id));
    if (al.some(r => r.stage === 'Dipesan')) return 'Dipesan';
    if (al.some(r => r.stage === 'Diambil')) return 'Diambil';
    return 'Diterima';
  }
  const availSekam = m => S.lots.filter(l => l.released && (!m || l.mill === m)).reduce((a, l) => a + l.stok, 0);

  // FIFO berdasarkan waktu pencatatan (created); penggilingan pilihan didahulukan jika ada.
  function plan(kgBriket, pref) {
    let need = r2(kgBriket / cfg('rendemen_briket'));
    const lots = S.lots.filter(l => l.released && l.stok > 0.004)
      .sort((a, b) => ((pref && a.mill === +pref ? 0 : 1) - (pref && b.mill === +pref ? 0 : 1)) || a.created.localeCompare(b.created));
    const items = [];
    for (const l of lots) { if (need <= 0.004) break; const t = r2(Math.min(l.stok, need)); items.push({ lot: l.id, mill: l.mill, sekam: t }); need = r2(need - t); }
    return { ok: need <= 0.05, short: r2(need * cfg('rendemen_briket')), items };
  }
  function allocate(r, when, actor) {
    const p = plan(r.kg, r.pref);
    if (!p.ok) return false;               // tidak pernah melebihi stok
    p.items.forEach(a => { const l = S.lots.find(x => x.id === a.lot); l.stok = r2(l.stok - a.sekam); if (l.stok < 0.005) l.stok = 0; ev(l, 'Permintaan Disetujui', actor, when, `${r.id} (${r.nama}): ${a.sekam} kg sekam`); });
    r.allocs = p.items; r.status = 'Tercocok'; r.stage = 'Dipesan';
    act('status', `Permintaan ${r.nama} tercocok. Lot ${p.items.map(a => a.lot).join(', ')} dipesan.`, when, r.id);
    return true;
  }
  function submit(o, when) {
    const r = { id: `REQ-${String(++S.n.req).padStart(3, '0')}`, nama: o.nama, jenis: o.jenis, kg: +o.kg, tanggal: o.tanggal, wilayah: o.wilayah || '', pref: +o.pref || 0, status: '', stage: '', allocs: [], created: when };
    S.reqs.push(r);
    act('permintaan', `${r.nama} mengajukan ${fmtKg(r.kg)} briket.`, when, r.id);
    if (!plan(r.kg, r.pref).ok) r.status = 'Stok Kurang';
    else if (o.pending) r.status = 'Menunggu Persetujuan';
    else allocate(r, when, 'Sistem pencocokan (otomatis)');
    return r;
  }
  function advance(r, when) {
    if (r.status !== 'Tercocok') return;
    const next = r.stage === 'Dipesan' ? ['Diambil', 'Material Diambil'] : r.stage === 'Diambil' ? ['Diterima', 'Material Diterima'] : null;
    if (!next) return;
    r.stage = next[0];
    r.allocs.forEach(a => ev(S.lots.find(l => l.id === a.lot), next[1], r.nama, when, `${r.id}: ${a.sekam} kg sekam`));
    act(next[0] === 'Diterima' ? 'selesai' : 'status', `${r.id} (${r.nama}): ${next[1].toLowerCase()}.`, when, r.id);
  }

  function seed() {
    S = { cfg: JSON.parse(JSON.stringify(DEF_CFG)), lots: [], reqs: [], acts: [], n: { lot: 0, req: 0 } };
    mkLot({ mill: 1, date: '2026-12-03', gabah: 1500, kondisi: 'Kering', release: true, ts: ts('03', '08', '10'), notes: 'Giling pagi' });
    mkLot({ mill: 2, date: '2026-12-05', gabah: 1800, kondisi: 'Kering', release: true, ts: ts('05', '08', '20') });
    const r1 = submit({ nama: 'Sate Madura Pak Budi (Simulasi)', jenis: 'Pedagang sate', kg: 150, tanggal: '2026-12-08', wilayah: 'Sidoarjo' }, ts('07', '09', '30'));
    advance(r1, ts('08', '10', '00')); advance(r1, ts('08', '14', '20'));
    mkLot({ mill: 1, date: '2026-12-08', gabah: 2000, kondisi: 'Kering', release: true, ts: ts('08', '08', '05') });
    mkLot({ mill: 2, date: '2026-12-10', gabah: 2000, kondisi: 'Kering', release: true, ts: ts('10', '08', '40') });
    mkLot({ mill: 1, date: '2026-12-12', gabah: 1500, kondisi: 'Lembap', release: true, ts: ts('12', '08', '25') });
    submit({ nama: 'CV Briket Karya (Simulasi)', jenis: 'Produsen briket', kg: 5000, tanggal: '2026-12-22', wilayah: 'Gresik' }, ts('16', '13', '20'));
    mkLot({ mill: 1, date: '2026-12-17', gabah: 1000, kondisi: 'Kering', release: false, ts: ts('17', '08', '15'), notes: 'Menunggu pengecekan kadar air' });
    submit({ nama: 'Batu Bata UD Mandiri (Simulasi)', jenis: 'Pabrik bata', kg: 300, tanggal: '2026-12-24', wilayah: 'Sidoarjo', pending: true }, ts('19', '16', '40'));
    save();
  }
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  if (!S) seed();

  const pubLot = l => { const c = calc(l.sekam); return { id: l.id, mill_id: l.mill, mill_name: mill(l.mill).name, wilayah: mill(l.mill).wilayah, date: l.date, gabah_kg: l.gabah, sekam_kg: l.sekam, stok_sekam_kg: l.stok, briket_kg: r2(c.briket), nilai_rp: Math.round(c.nilaiBriket), kondisi: l.kondisi, notes: l.notes, status: lotStatus(l), created_at: l.created }; };
  const pubReq = r => ({ id: r.id, nama: r.nama, jenis: r.jenis, kg_briket: r.kg, tanggal: r.tanggal, wilayah: r.wilayah, status: r.status, stage: r.stage, allocations: r.allocs.map(a => ({ lot_id: a.lot, sekam_kg: a.sekam })), created_at: r.created });
  const fail = m => { throw new Error(m); };

  window.MockBackend = {
    reset() { seed(); },
    getParameters() { return Object.entries(S.cfg).map(([key, p]) => ({ key, ...p })); },
    getMills() { return MILLS.map(m => ({ ...m, stok_sekam_kg: availSekam(m.id) })); },
    getSupplies() { return S.lots.slice().sort((a, b) => b.created.localeCompare(a.created)).map(pubLot); },
    getSupply(id) { const l = S.lots.find(x => x.id === id) || fail('Lot tidak ditemukan'); return pubLot(l); },
    createSupply(p) {
      const g = Number(p.gabah_kg);
      if (!mill(p.mill_id)) fail('Pilih titik penggilingan.');
      if (!(g > 0)) fail('Berat gabah harus lebih dari 0 kg.');
      if (!p.date) fail('Tanggal penggilingan wajib diisi.');
      const lot = mkLot({ mill: p.mill_id, date: p.date, gabah: g, kondisi: p.kondisi || 'Kering', notes: p.notes, release: !!p.release, ts: new Date().toISOString() });
      save(); return pubLot(lot);
    },
    releaseSupply(id) { const l = S.lots.find(x => x.id === id) || fail('Lot tidak ditemukan'); release(l, new Date().toISOString()); save(); return pubLot(l); },
    getTraceability(id) { const l = S.lots.find(x => x.id === id) || fail('Lot tidak ditemukan'); return { lot_id: id, events: l.events.map((e, i) => ({ seq: i + 1, ...e })), verification: null }; },
    summary() {
      const t = S.lots.reduce((a, l) => { const c = calc(l.sekam); a.gabah += l.gabah; a.sekam += l.sekam; a.karung += c.karung; a.briket += c.briket; a.nilai += c.nilaiBriket; a.lama += c.nilaiLama; a.emisi += c.emisi; return a; }, { gabah: 0, sekam: 0, karung: 0, briket: 0, nilai: 0, lama: 0, emisi: 0 });
      const st = k => S.cfg[k].status === 'ph' ? 'ph' : 'obs';
      const worst = ks => ks.some(k => S.cfg[k].status === 'ph') ? 'ph' : ks.some(k => S.cfg[k].status === 'lit') ? 'lit' : 'obs';
      return { gabah_kg: t.gabah, sekam_kg: t.sekam, karung: t.karung, briket_kg: t.briket, stok_briket_kg: availSekam() * cfg('rendemen_briket'), nilai_rp: t.nilai, selisih_rp: t.nilai - t.lama, emisi_kg: t.emisi, lot_count: S.lots.length, mill_count: new Set(S.lots.map(l => l.mill)).size, berat_per_karung_kg: cfg('berat_per_karung_kg'),
        provenance: { gabah: 'obs', sekam: st('rasio_sekam'), briket: worst(['rasio_sekam', 'rendemen_briket']), nilai: worst(['rasio_sekam', 'rendemen_briket', 'harga_briket_per_kg_rp']), emisi: worst(['rendemen_briket', 'faktor_emisi']) } };
    },
    aggregation() {
      return { mills: MILLS.map(m => { const ls = S.lots.filter(l => l.mill === m.id); const t = ls.reduce((a, l) => { const c = calc(l.sekam); a.sekam += l.sekam; a.nilaiBriket += c.nilaiBriket; a.nilaiLama += c.nilaiLama; return a; }, { sekam: 0, nilaiBriket: 0, nilaiLama: 0 });
        return { id: m.id, name: m.name, wilayah: m.wilayah, lot_count: ls.length, sekam_kg: t.sekam, stok_sekam_kg: availSekam(m.id), stok_briket_kg: availSekam(m.id) * cfg('rendemen_briket'), nilai_sekam_rp: Math.round(t.nilaiLama), nilai_briket_rp: Math.round(t.nilaiBriket) }; }) };
    },
    getDemands() { return S.reqs.slice().sort((a, b) => b.created.localeCompare(a.created)).map(pubReq); },
    simulate(p) {
      const qty = Number(p.kg_briket) || 0;
      const recs = MILLS.map(m => {
        const avail = availSekam(m.id) * cfg('rendemen_briket');
        const stockS = qty > 0 ? Math.min(avail / qty, 1) * 60 : 0;
        let regS = 12.5, regT = 'Wilayah penggilingan belum diatur';   // nilai netral: KONFIRMASI backend
        if (m.wilayah) { const a = norm(m.wilayah), b = norm(p.wilayah); if (b && (a.includes(b) || b.includes(a))) { regS = 25; regT = `Wilayah sama (${m.wilayah})`; } else if (b) { regS = 0; regT = `Beda wilayah (${m.wilayah})`; } else { regS = 12.5; regT = `Wilayah: ${m.wilayah}`; } }
        const first = S.lots.filter(l => l.mill === m.id && l.released && l.stok > 0.004).map(l => l.date).sort()[0];
        let schS = 0, schT = 'Belum ada stok siap';
        if (first) { if (!p.tanggal) { schS = 7; schT = `Stok siap sejak ${first}`; } else if (first <= p.tanggal) { schS = 15; schT = `Stok siap sebelum ${p.tanggal}`; } else { schT = `Stok baru siap ${first}`; } }
        return { mill_id: m.id, mill_name: m.name, stok_briket_kg: r2(avail), cukup: qty > 0 && avail >= qty - 0.005, score: Math.round(stockS + regS + schS), breakdown: { stok: Math.round(stockS), wilayah: regS, jadwal: schS }, wilayah_note: regT, jadwal_note: schT };
      }).sort((a, b) => b.score - a.score);
      const pl = plan(qty, p.pref);
      return { recommendations: recs, stok_total_briket_kg: r2(availSekam() * cfg('rendemen_briket')), plan: { cukup: qty > 0 && pl.ok, kurang_briket_kg: pl.ok ? 0 : pl.short, items: pl.items.map(a => ({ lot_id: a.lot, mill_id: a.mill, sekam_kg: a.sekam })) } };
    },
    createDemand(p) {
      if (!norm(p.nama)) fail('Nama usaha pembeli wajib diisi.');
      if (!(Number(p.kg_briket) > 0)) fail('Kebutuhan briket harus lebih dari 0 kg.');
      const r = submit({ nama: p.nama.trim(), jenis: p.jenis, kg: p.kg_briket, tanggal: p.tanggal, wilayah: p.wilayah, pref: p.pref }, new Date().toISOString());
      save(); return pubReq(r);
    },
    demandAction(id, action) {
      const r = S.reqs.find(x => x.id === id) || fail('Permintaan tidak ditemukan');
      const when = new Date().toISOString();
      if (action === 'approve' || action === 'rematch') { if (!allocate(r, when, 'Pemilik penggilingan')) { r.status = 'Stok Kurang'; save(); fail('Stok masih kurang, alokasi dibatalkan.'); } }
      else if (action === 'reject') { r.status = 'Ditolak'; act('status', `Permintaan ${r.nama} ditolak.`, when, r.id); }
      else if (action === 'advance') advance(r, when);
      save(); return pubReq(r);
    },
    activities() { return S.acts.slice(0, 8); }
  };
})();
