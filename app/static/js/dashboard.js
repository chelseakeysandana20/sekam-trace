/* Dashboard: semua data dibaca lewat DataService (sumber sama dengan Input Pasokan). */
(() => {
  const $ = id => document.getElementById(id);
  const { esc, kg, rp, num, badge, provBadge, reqBadge, toast } = App;
  let charts = {};

  const kpiCard = (label, icon, tone, value, sub, prov, bar) => `
    <article class="h-full bg-surface-container-lowest border border-surface-container rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
      <div class="flex items-center justify-between gap-gutter-sm"><span class="font-label text-label-sm text-on-surface-variant">${label}</span><span class="inline-flex items-center justify-center w-8 h-8 rounded-md ${tone}"><span class="material-symbols-outlined text-[18px]">${icon}</span></span></div>
      <div><div class="font-headline text-headline-lg tabular">${value}</div><div class="text-body-sm text-on-surface-variant mt-1 tabular">${sub}</div>${bar != null ? `<div class="w-full h-1.5 rounded-full bg-surface-container-low mt-2 overflow-hidden"><div class="h-full rounded-full bg-primary" style="width:${Math.min(100, bar)}%"></div></div>` : ''}</div>
      <div class="pt-gutter-xs border-t border-surface-container-low">${provBadge(prov)}</div>
    </article>`;

  async function loadKpi() {
    $('kpiGrid').innerHTML = Array(5).fill('<div class="h-[176px] skeleton"></div>').join('');
    try {
      const s = await DataService.getSummary();
      const p = s.provenance;
      $('kpiGrid').innerHTML =
        kpiCard('Total gabah digiling', 'grass', 'bg-emerald-soft text-on-emerald-soft', kg(s.gabah_kg), `${s.lot_count} lot dari ${s.mill_count} penggilingan`, p.gabah) +
        kpiCard('Estimasi sekam terkumpul', 'inventory_2', 'bg-emerald-soft text-on-emerald-soft', kg(s.sekam_kg), `≈ ${num(s.karung)} karung (${num(s.berat_per_karung_kg)} kg)`, p.sekam) +
        kpiCard('Potensi briket', 'local_fire_department', 'bg-emerald-soft text-on-emerald-soft', kg(s.briket_kg, 1), `Sisa stok siap: ${kg(s.stok_briket_kg, 1)}`, p.briket, s.briket_kg ? s.stok_briket_kg / s.briket_kg * 100 : 0) +
        kpiCard('Estimasi nilai ekonomi', 'payments', 'bg-amber-soft text-on-amber-soft', rp(s.nilai_rp), `Selisih vs jual sekam: ${rp(s.selisih_rp)}`, p.nilai) +
        kpiCard('Pengurangan emisi', 'co2', 'bg-teal-soft text-on-teal-soft', `${num(s.emisi_kg)} kg CO₂e`, 'Dari seluruh potensi briket', p.emisi);
    } catch (e) { $('kpiGrid').innerHTML = `<div class="col-span-full">${App.errorState(e.message, 'retryKpi')}</div>`; const b = $('retryKpi'); if (b) b.onclick = loadKpi; }
  }

  function drawChart(key, canvasId, cfg) { if (charts[key]) charts[key].destroy(); charts[key] = new Chart($(canvasId), cfg); }
  async function loadCharts() {
    try {
      const { mills } = await DataService.getAggregation();
      const names = mills.map(m => m.name);
      if (typeof Chart === 'undefined') throw new Error('Chart.js gagal dimuat (periksa koneksi internet).');
      drawChart('eco', 'chEco', { type: 'bar', data: { labels: names, datasets: [
        { label: 'Jual sekam saat ini', data: mills.map(m => m.nilai_sekam_rp), backgroundColor: '#CBD5E1', borderRadius: 6 },
        { label: 'Potensi briket', data: mills.map(m => m.nilai_briket_rp), backgroundColor: '#047857', borderRadius: 6 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${rp(c.parsed.y)}` } } }, scales: { y: { ticks: { callback: v => rp(v) } } } } });
      $('ecoNote').innerHTML = `Nilai briket memakai harga & rendemen berlabel ${badge('Placeholder', 'amber')}; bukan hasil pengukuran.`;
      drawChart('dist', 'chDist', { type: 'doughnut', data: { labels: names, datasets: [{ data: mills.map(m => m.stok_sekam_kg), backgroundColor: ['#005D42', '#10B981', '#0F766E', '#D97706'], borderWidth: 0 }] },
        options: { responsive: true, maintainAspectRatio: false, cutout: '65%', plugins: { legend: { position: 'right' }, tooltip: { callbacks: { label: c => `${c.label}: ${kg(c.parsed, 1)} sekam` } } } } });
      $('millStock').innerHTML = mills.map(m => `<div class="flex items-center justify-between gap-gutter-md rounded-md bg-surface-container-low px-gutter-md py-gutter-sm"><div><div class="font-label text-label-lg">${esc(m.name)}</div><div class="text-body-sm text-on-surface-variant">${esc(m.wilayah || 'Wilayah belum diatur')} · ${m.lot_count} lot</div></div><div class="text-right tabular"><div class="font-label text-label-lg">${kg(m.stok_sekam_kg, 1)}</div><div class="text-body-sm text-on-surface-variant">≈ ${kg(m.stok_briket_kg, 1)} briket</div></div></div>`).join('');
    } catch (e) { $('millStock').innerHTML = App.errorState(e.message, 'retryCh'); const b = $('retryCh'); if (b) b.onclick = loadCharts; }
  }

  // ---- Simulasi & rekomendasi ----
  
  const formData = () => ({ nama: $('rqNama').value, jenis: $('rqJenis').value, kg_briket: $('rqKg').value, tanggal: $('rqTgl').value, wilayah: $('rqWil').value.trim(), pref: +$('rqPref').value });
  async function simulate() {
    const f = formData(), qty = Number(f.kg_briket) || 0;
    if (qty <= 0) {
      $('recoBox').innerHTML = '<p class="text-body-sm text-on-surface-variant">Isi kebutuhan briket (&gt; 0 kg) untuk melihat skor dan rencana alokasi.</p>';
      $('rqSubmit').disabled = false;
      return;
    }
    try {
      const r = await DataService.simulateDemand(f);
      const pl = r.plan;
      const status = qty <= 0 ? '' : pl.cukup ? badge('Stok cukup', 'green') : badge(`Stok Kurang: kurang ${kg(pl.kurang_briket_kg, 1)}`, 'red');
      $('recoBox').innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-gutter-sm mb-gutter-md"><span class="text-body-sm text-on-surface-variant">Stok briket tersedia: <b class="text-on-surface tabular">${kg(r.stok_total_briket_kg, 1)}</b></span>${status}</div>
        <div class="flex flex-col gap-gutter-md">${r.recommendations.map((m, i) => `
          <div class="rounded-md border ${i === 0 && qty > 0 ? 'border-primary' : 'border-surface-container'} p-gutter-md flex flex-col gap-gutter-sm">
            <div class="flex items-center justify-between"><span class="font-label text-label-lg flex items-center gap-gutter-sm">${esc(m.mill_name)} ${i === 0 && qty > 0 ? badge('Disarankan', 'green') : ''}</span><span class="font-headline text-title-md tabular">${qty > 0 ? m.score : '—'}<span class="text-body-sm text-on-surface-variant font-body">/100</span></span></div>
            <div class="w-full h-1.5 rounded-full bg-surface-container-low overflow-hidden"><div class="h-full bg-primary" style="width:${qty > 0 ? m.score : 0}%"></div></div>
            <div class="flex flex-wrap gap-gutter-xs">${badge(`Stok ${kg(m.stok_briket_kg, 1)}${qty > 0 ? (m.cukup ? ' cukup' : ' kurang') : ''}`, qty > 0 ? (m.cukup ? 'green' : 'red') : 'slate')}${badge(m.wilayah_note)}${badge(m.jadwal_note)}</div>
            ${qty > 0 ? `<div class="text-body-sm text-on-surface-variant tabular">Stok ${m.breakdown.stok}/60 · Wilayah ${num(m.breakdown.wilayah, m.breakdown.wilayah % 1 ? 1 : 0)}/25 · Jadwal ${m.breakdown.jadwal}/15</div>` : ''}
          </div>`).join('')}</div>
        ${qty > 0 ? `<div class="mt-gutter-lg"><div class="font-label text-label-lg mb-gutter-xs">Rencana alokasi lot (FIFO)</div>${pl.items.length ? `<ul class="text-body-sm flex flex-col gap-gutter-xs">${pl.items.map(a => `<li class="flex justify-between"><span class="font-mono text-mono-sm">${esc(a.lot_id)}</span><span class="tabular">${kg(a.sekam_kg, 1)} sekam</span></li>`).join('')}</ul>` : '<p class="text-body-sm text-on-surface-variant">Tidak ada lot yang dapat dialokasikan.</p>'}</div>` : '<p class="text-body-sm text-on-surface-variant mt-gutter-md">Isi kebutuhan briket untuk melihat skor dan rencana alokasi.</p>'}`;
      $('rqSubmit').disabled = false;
    } catch (e) { $('recoBox').innerHTML = App.errorState(e.message); }
  }

  async function loadMillsSelect() {
    try { const ms = await DataService.getMills(); $('rqPref').innerHTML = '<option value="0">Otomatis (FIFO)</option>' + ms.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join(''); } catch (e) { toast(e.message, 'bad'); }
  }

  // ---- Daftar permintaan & aktivitas ----
  function reqActions(r) {
    const b = (a, t, primary) => `<button data-act="${a}" data-id="${esc(r.id)}" class="px-gutter-md min-h-[32px] rounded-md text-label-sm font-label whitespace-nowrap ${primary ? 'bg-primary text-on-primary hover:bg-primary-container' : 'border border-surface-container hover:bg-surface-container-low'}">${t}</button>`;
    if (r.status === 'Menunggu Persetujuan') return b('approve', 'Setujui', 1) + ' ' + b('reject', 'Tolak');
    if (r.status === 'Tercocok') return r.stage === 'Dipesan' ? b('advance', 'Tandai diambil') : r.stage === 'Diambil' ? b('advance', 'Konfirmasi diterima', 1) : badge('Selesai', 'solid');
    if (r.status === 'Stok Kurang') return b('rematch', 'Cocokkan ulang');
    return '';
  }
  async function loadDemands() {
    $('reqTable').innerHTML = '<div class="h-24 skeleton"></div>';
    try {
      const rows = await DataService.getDemands();
      if (!rows.length) { $('reqTable').innerHTML = App.emptyState('shopping_basket', 'Belum ada permintaan', 'Ajukan permintaan lewat form simulasi.'); return; }
      $('reqTable').innerHTML = `<table class="w-full text-body-sm min-w-[880px]"><thead><tr class="bg-surface-container-low text-on-surface-variant text-label-sm font-label text-left">${['ID', 'Pembeli', 'Kebutuhan', 'Tanggal', 'Wilayah', 'Status', 'Alokasi lot', 'Aksi'].map(h => `<th class="px-gutter-md py-gutter-sm font-semibold">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr class="border-t border-surface-container-low hover:bg-surface-container-low/60 transition-colors duration-100">
        <td class="px-gutter-md py-gutter-md font-mono text-mono-sm">${esc(r.id)}</td>
        <td class="px-gutter-md"><div class="font-label text-label-lg">${esc(r.nama)}</div><div class="text-on-surface-variant">${esc(r.jenis)}</div></td>
        <td class="px-gutter-md tabular">${kg(r.kg_briket)} briket</td><td class="px-gutter-md tabular whitespace-nowrap">${App.date(r.tanggal)}</td><td class="px-gutter-md">${esc(r.wilayah || '-')}</td>
        <td class="px-gutter-md">${reqBadge(r.status)}${r.status === 'Tercocok' ? `<div class="text-on-surface-variant mt-1">${esc(r.stage)}</div>` : ''}</td>
        <td class="px-gutter-md font-mono text-mono-sm">${r.allocations.length ? r.allocations.map(a => `${esc(a.lot_id)}<br><span class="text-on-surface-variant">${kg(a.sekam_kg, 1)}</span>`).join('<br>') : '<span class="text-on-surface-variant font-body">-</span>'}</td>
        <td class="px-gutter-md"><div class="flex gap-gutter-xs">${reqActions(r)}</div></td></tr>`).join('')}</tbody></table>`;
    } catch (e) { $('reqTable').innerHTML = App.errorState(e.message, 'retryReq'); const b = $('retryReq'); if (b) b.onclick = loadDemands; }
  }
  async function loadActivities() {
    try {
      const a = await DataService.getActivities();
      $('actFeed').innerHTML = a.length ? a.map(x => `<li class="flex gap-gutter-sm"><span class="mt-1.5 w-2 h-2 rounded-full shrink-0 ${x.type === 'selesai' ? 'bg-primary' : x.type === 'permintaan' ? 'bg-amber-accent' : 'bg-teal-accent'}"></span><div><div class="text-body-sm">${esc(x.text)}</div><div class="text-body-sm text-on-surface-variant">${App.dateTime(x.ts)}</div></div></li>`).join('') : App.emptyState('history', 'Belum ada aktivitas');
    } catch (e) { $('actFeed').innerHTML = App.errorState(e.message); }
  }
  const refreshAll = () => Promise.all([loadKpi(), loadCharts(), loadDemands(), loadActivities(), loadMillsSelect().then(simulate)]);

  document.addEventListener('DOMContentLoaded', () => {
    refreshAll();
    ['rqKg', 'rqTgl', 'rqWil', 'rqPref'].forEach(id => $(id).addEventListener('input', App.debounce(simulate, 200)));
    $('reqForm').addEventListener('submit', async e => {
      e.preventDefault();
      const f = formData(); let ok = true;
      $('eNama').textContent = f.nama.trim() ? '' : (ok = false, 'Nama usaha wajib diisi.');
      $('eKg').textContent = Number(f.kg_briket) > 0 ? '' : (ok = false, 'Masukkan kebutuhan lebih dari 0 kg.');
      if (!ok) return;
      $('rqSubmit').disabled = true;
      try {
        const r = await DataService.createDemand(f);
        toast(r.status === 'Stok Kurang' ? `${r.id} berstatus Stok Kurang. Tidak ada stok yang dialokasikan.` : `${r.id} ${r.status === 'Tercocok' ? 'tercocok dan stok dialokasikan' : 'tercatat'}.`, r.status === 'Stok Kurang' ? 'bad' : 'ok');
        $('reqForm').reset(); $('eNama').textContent = $('eKg').textContent = '';
        await refreshAll();
      } catch (err) { toast(err.message, 'bad'); }
      $('rqSubmit').disabled = false;
    });
    $('reqTable').addEventListener('click', async e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      b.disabled = true;
      try { await DataService.demandAction(b.dataset.id, b.dataset.act); toast('Status diperbarui.'); } catch (err) { toast(err.message, 'bad'); }
      refreshAll();
    });
  });
})();
