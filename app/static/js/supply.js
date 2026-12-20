/* Input Pasokan & Riwayat. Pratinjau memakai parameter dari DataService (bukan angka tetap). */
(() => {
  const $ = id => document.getElementById(id);
  const { esc, kg, rp, num, badge, provBadge, lotBadge, toast } = App;
  let params = {}, lots = [], mills = [];

  // PRATINJAU SEMENTARA: rumus identik dengan spesifikasi (sekam = gabah × rasio). Nilai resmi
  // tetap dari backend setelah lot disimpan. TODO(backend): konfirmasi parameter & rumus.
  function preview(g) {
    const sekam = g * params.rasio_sekam.v, briket = sekam * params.rendemen_briket.v;
    const lama = sekam / params.berat_per_karung_kg.v * params.harga_karung_acuan_rp.v, nilai = briket * params.harga_briket_per_kg_rp.v;
    return { sekam, karung: sekam / params.berat_per_karung_kg.v, briket, nilai, selisih: nilai - lama };
  }
  const worst = ks => ks.some(k => params[k].status === 'ph') ? 'ph' : ks.some(k => params[k].status === 'lit') ? 'lit' : 'obs';
  function renderPreview() {
    if (!params.rasio_sekam) return;
    const g = Number($('fGabah').value), ok = g > 0, x = ok ? preview(g) : null;
    $('pvMode').innerHTML = badge('Estimasi sementara', 'amber');
    const row = (l, f, v, p) => `<div class="flex items-start justify-between gap-gutter-md py-gutter-md border-t border-surface-container-low first:border-0"><div><div class="font-label text-label-lg">${l}</div><div class="text-body-sm text-on-surface-variant">${f}</div></div><div class="text-right"><div class="font-headline text-title-md tabular">${v}</div>${provBadge(p)}</div></div>`;
    $('pvBody').innerHTML = row('Berat gabah', 'Input pengguna', ok ? kg(g) : '—', 'obs') +
      row('Estimasi sekam', `gabah × ${num(params.rasio_sekam.v * 100)}%`, ok ? kg(x.sekam, 1) : '—', params.rasio_sekam.status) +
      row('Estimasi karung', `sekam ÷ ${num(params.berat_per_karung_kg.v)} kg per karung`, ok ? `${num(x.karung, 1)} karung` : '—', worst(['rasio_sekam', 'berat_per_karung_kg'])) +
      row('Potensi briket', `sekam × ${num(params.rendemen_briket.v, 2)}`, ok ? kg(x.briket, 1) : '—', worst(['rasio_sekam', 'rendemen_briket'])) +
      row('Estimasi nilai ekonomi', `briket × ${rp(params.harga_briket_per_kg_rp.v)}/kg` + (ok ? ` · selisih ${rp(x.selisih)} vs jual sekam` : ''), ok ? rp(x.nilai) : '—', worst(['rasio_sekam', 'rendemen_briket', 'harga_briket_per_kg_rp'])) +
      `<p class="text-body-sm text-on-surface-variant mt-gutter-md">Parameter berlabel Placeholder belum diverifikasi lapangan. Angka ini bukan hasil pengukuran.</p>`;
  }

  function filtered() {
    const q = $('lotSearch').value.toLowerCase().trim(), st = $('lotStatus').value, f = $('lotFrom').value, t = $('lotTo').value;
    return lots.filter(l => (!st || l.status === st) && (!f || l.date >= f) && (!t || l.date <= t) && (!q || (l.id + ' ' + l.mill_name).toLowerCase().includes(q)));
  }
  function renderTable() {
    const rows = filtered();
    if (!rows.length) { $('lotTable').innerHTML = App.emptyState('inventory_2', lots.length ? 'Tidak ada lot yang cocok' : 'Belum ada pasokan', lots.length ? 'Ubah kata kunci atau filter.' : 'Simpan pasokan pertama lewat form di atas.'); return; }
    const th = (t, r) => `<th class="px-gutter-md py-gutter-sm font-semibold ${r ? 'text-right' : 'text-left'}">${t}</th>`;
    $('lotTable').innerHTML = `<table class="w-full text-body-sm min-w-[980px]"><thead><tr class="bg-surface-container-low text-on-surface-variant text-label-sm font-label">${th('Lot ID') + th('Tanggal') + th('Gabah', 1) + th('Sekam', 1) + th('Stok tersedia', 1) + th('Potensi briket', 1) + th('Nilai ekonomi', 1) + th('Status') + th('Aksi')}</tr></thead><tbody>${rows.map(l => `<tr class="border-t border-surface-container-low hover:bg-surface-container-low/60 transition-colors duration-100">
      <td class="px-gutter-md py-gutter-md"><div class="font-mono text-mono-sm">${esc(l.id)}</div><div class="text-on-surface-variant">${esc(l.mill_name)}</div></td>
      <td class="px-gutter-md tabular whitespace-nowrap">${App.date(l.date)}</td>
      <td class="px-gutter-md text-right tabular">${kg(l.gabah_kg)}</td><td class="px-gutter-md text-right tabular">${kg(l.sekam_kg, 1)}</td><td class="px-gutter-md text-right tabular">${kg(l.stok_sekam_kg, 1)}</td><td class="px-gutter-md text-right tabular">${kg(l.briket_kg, 1)}</td><td class="px-gutter-md text-right tabular">${rp(l.nilai_rp)}</td>
      <td class="px-gutter-md">${lotBadge(l.status)}</td>
      <td class="px-gutter-md"><button data-detail="${esc(l.id)}" class="px-gutter-md min-h-[32px] rounded-md border border-surface-container text-label-sm font-label hover:bg-surface-container-low">Detail</button></td></tr>`).join('')}</tbody></table>`;
  }
  async function loadLots() {
    $('lotTable').innerHTML = '<div class="h-24 skeleton"></div>';
    try { lots = await DataService.getSupplies(); renderTable(); }
    catch (e) { $('lotTable').innerHTML = App.errorState(e.message, 'retryLots'); const b = $('retryLots'); if (b) b.onclick = loadLots; }
  }

  async function showDetail(id) {
    try {
      const [l, tr] = await Promise.all([DataService.getSupply(id), DataService.getTraceability(id)]);
      const dl = (a, b) => `<div><dt class="text-label-sm font-label text-on-surface-variant">${a}</dt><dd class="font-body text-body-md tabular">${b}</dd></div>`;
      const noHash = tr.events.every(e => !e.hash);
      App.modal(`Detail ${l.id}`, `
        <div class="flex items-center gap-gutter-sm mb-gutter-lg"><span class="font-mono text-mono-sm">${esc(l.id)}</span>${lotBadge(l.status)}</div>
        <dl class="grid grid-cols-2 gap-gutter-lg mb-gutter-xl">${dl('Asal pasokan', esc(l.mill_name) + (l.wilayah ? ` · ${esc(l.wilayah)}` : ''))}${dl('Tanggal penggilingan', App.date(l.date))}${dl('Gabah digiling', kg(l.gabah_kg))}${dl('Sekam tercatat', kg(l.sekam_kg, 1))}${dl('Stok tersedia', kg(l.stok_sekam_kg, 1))}${dl('Potensi briket', kg(l.briket_kg, 1))}${dl('Nilai ekonomi', rp(l.nilai_rp) + ' ' + provBadge('ph'))}${dl('Kondisi sekam', esc(l.kondisi))}${l.notes ? dl('Catatan', esc(l.notes)) : ''}</dl>
        ${l.status === 'Tercatat' ? '<button id="releaseBtn" class="mb-gutter-xl min-h-[40px] px-gutter-lg rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container">Rilis ke pembeli</button>' : ''}
        <h3 class="font-headline text-title-md mb-gutter-sm">Riwayat lot</h3>
        ${noHash ? `<div class="rounded-md bg-amber-soft text-on-amber-soft p-gutter-md text-body-sm mb-gutter-md">Hash SHA-256 dan verifikasi integritas belum tersedia dari backend. Riwayat di bawah hanya pencatatan kejadian.</div>` : ''}
        <ol class="flex flex-col gap-gutter-md border-l-2 border-surface-container pl-gutter-lg ml-1">${tr.events.map(e => `<li><div class="font-label text-label-lg">${esc(e.event)}</div><div class="text-body-sm text-on-surface-variant">${esc(e.actor)} · ${App.dateTime(e.ts)}</div>${e.detail ? `<div class="text-body-sm">${esc(e.detail)}</div>` : ''}${e.hash ? `<div class="font-mono text-mono-sm break-all text-on-surface-variant">${esc(e.hash)}</div>` : ''}</li>`).join('')}</ol>`);
      const rb = $('releaseBtn');
      if (rb) rb.onclick = async () => { try { await DataService.releaseSupply(id); App.closeModal(); toast(`${id} kini Tersedia.`); loadLots(); } catch (e) { toast(e.message, 'bad'); } };
    } catch (e) { toast(e.message, 'bad'); }
  }

  function validate() {
    const g = Number($('fGabah').value); let ok = true;
    const set = (id, m) => { $(id).textContent = m || ''; if (m) ok = false; };
    set('eMill', $('fMill').value ? '' : 'Pilih titik penggilingan.');
    set('eDate', !$('fDate').value ? 'Tanggal wajib diisi.' : $('fDate').value > App.todayISO() ? 'Tanggal tidak boleh di masa depan.' : '');
    set('eGabah', !$('fGabah').value ? 'Berat gabah wajib diisi.' : !(g > 0) ? 'Berat harus lebih dari 0 kg.' : g > 1000000 ? 'Nilai terlalu besar, periksa kembali.' : '');
    return ok;
  }

  document.addEventListener('DOMContentLoaded', async () => {
    $('fDate').value = App.todayISO(); $('fDate').max = App.todayISO();
    try {
      const [ps, ms] = await Promise.all([DataService.getParameters(), DataService.getMills()]);
      ps.forEach(p => params[p.key] = p); mills = ms;
      $('fMill').innerHTML = '<option value="">Pilih penggilingan</option>' + ms.map(m => `<option value="${m.id}">${esc(m.name)}${m.wilayah ? ' · ' + esc(m.wilayah) : ''}</option>`).join('');
      renderPreview();
    } catch (e) { $('pvBody').innerHTML = App.errorState('Parameter tidak dapat dimuat: ' + e.message); }
    loadLots();
    $('fGabah').addEventListener('input', renderPreview);
    ['lotSearch', 'lotStatus', 'lotFrom', 'lotTo'].forEach(id => $(id).addEventListener('input', renderTable));
    $('lotTable').addEventListener('click', e => { const b = e.target.closest('[data-detail]'); if (b) showDetail(b.dataset.detail); });
    $('supplyForm').addEventListener('submit', async e => {
      e.preventDefault();
      if (!validate()) return;
      $('fSubmit').disabled = true;
      try {
        const lot = await DataService.createSupply({ mill_id: +$('fMill').value, date: $('fDate').value, gabah_kg: Number($('fGabah').value), kondisi: document.querySelector('input[name=fKondisi]:checked').value, notes: $('fNotes').value.trim(), release: $('fRelease').checked });
        toast(`Pasokan tersimpan. Lot ${lot.id} dibuat (${lot.status}).`);
        $('fGabah').value = ''; $('fNotes').value = ''; renderPreview(); await loadLots();
      } catch (err) { toast(err.message, 'bad'); }
      $('fSubmit').disabled = false;
    });
  });
})();
