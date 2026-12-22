/* Helper bersama: format Indonesia, badge, toast, modal, shell (sidebar). */
const App = (() => {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n, d = 0) => Number(n).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
  const kg = (n, d = 0) => `${num(n, d)} kg`;
  const rp = n => (n < 0 ? '−' : '') + 'Rp' + num(Math.abs(Math.round(n)));
  const date = s => s ? new Date(String(s).length === 10 ? s + 'T12:00:00' : s).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
  const dateTime = s => s ? date(s) + ', ' + new Date(s).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':') : '-';
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  const TONE = { green: 'bg-emerald-soft text-on-emerald-soft', teal: 'bg-teal-soft text-on-teal-soft', amber: 'bg-amber-soft text-on-amber-soft', red: 'bg-error-container text-on-error-container', slate: 'bg-surface-container-low text-on-surface-variant', solid: 'bg-primary text-on-primary' };
  const badge = (text, tone = 'slate') => `<span class="inline-flex items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${TONE[tone]}">${esc(text)}</span>`;
  const PROV = { obs: ['Observasi awal', 'green'], lit: ['Asumsi literatur', 'teal'], ph: ['Placeholder', 'amber'] };
  const provBadge = s => badge(...(PROV[s] || PROV.ph));
  const LOT_TONE = { Tercatat: 'slate', Tersedia: 'green', Dipesan: 'amber', Diambil: 'teal', Diterima: 'solid' };
  const REQ_TONE = { 'Menunggu Persetujuan': 'amber', Tercocok: 'green', 'Stok Kurang': 'red', Ditolak: 'slate' };
  const lotBadge = s => badge(s, LOT_TONE[s]);
  const reqBadge = s => badge(s, REQ_TONE[s]);

  function toast(msg, type = 'ok') {
    const box = document.getElementById('toastBox');
    const el = document.createElement('div');
    const tone = type === 'bad' ? 'bg-error-container text-on-error-container' : 'bg-primary text-on-primary';
    el.className = `px-gutter-lg py-gutter-md rounded-md shadow-lg text-body-sm font-label max-w-sm flex items-center gap-gutter-sm ${tone}`;
    el.innerHTML = `<span class="material-symbols-outlined text-[18px]">${type === 'bad' ? 'error' : 'check_circle'}</span><span>${esc(msg)}</span>`;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }
  const modal = (title, html) => { document.getElementById('modalTitle').textContent = title; document.getElementById('modalBody').innerHTML = html; document.getElementById('appModal').hidden = false; };
  const closeModal = () => { document.getElementById('appModal').hidden = true; };
  const emptyState = (icon, title, sub) => `<div class="py-gutter-xl flex flex-col items-center gap-gutter-xs text-center text-on-surface-variant"><span class="material-symbols-outlined text-[32px]">${icon}</span><div class="font-label text-label-lg text-on-surface">${esc(title)}</div><div class="text-body-sm">${esc(sub || '')}</div></div>`;
  const errorState = (msg, retryId) => `<div class="py-gutter-xl flex flex-col items-center gap-gutter-sm text-center"><span class="material-symbols-outlined text-[32px] text-error">cloud_off</span><div class="text-body-sm text-on-surface-variant">${esc(msg)}</div>${retryId ? `<button id="${retryId}" class="px-gutter-lg min-h-[36px] rounded-md border border-surface-container text-label-sm font-label hover:bg-surface-container-low">Coba lagi</button>` : ''}</div>`;
  const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  function init() {
    const sb = document.getElementById('sidebar'), sc = document.getElementById('navScrim');
    const setNav = open => { sb.classList.toggle('-translate-x-full', !open); sc.classList.toggle('hidden', !open); };
    document.getElementById('navOpenBtn').onclick = () => setNav(true);
    document.getElementById('navCloseBtn').onclick = () => setNav(false);
    sc.onclick = () => setNav(false);
    document.querySelectorAll('[data-close-modal]').forEach(b => b.onclick = closeModal);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
    document.getElementById('todayChip').textContent = date(todayISO());
    if (DataService.useMock) {
    const modeNote = document.getElementById('dataModeNote');
    const rb = document.getElementById('resetMockBtn');
    if (DataService.useMock && typeof MockBackend !== 'undefined') {
      modeNote.textContent = 'Semua angka adalah data demonstrasi (mock). Parameter placeholder belum diverifikasi lapangan.';
      rb.hidden = false;
      rb.onclick = () => { if (confirm('Kembalikan data demo ke kondisi awal?')) { MockBackend.reset(); location.reload(); } };
    } else {
      modeNote.textContent = 'Mode API / SQLite (TKT 4). Parameter placeholder belum diverifikasi lapangan.';
      rb.hidden = true;
    }  
    }
    document.getElementById('openParamsBtn').onclick = async () => {
      setNav(false);
      try {
        const ps = await DataService.getParameters();
        const fmtV = p => p.key.startsWith('harga') ? rp(p.v) : num(p.v, p.v < 1 ? 2 : 0);
        modal('Parameter Model', `<p class="text-body-sm text-on-surface-variant mb-gutter-lg">Hanya-baca. Angka berlabel Placeholder belum berasal dari pengukuran lapangan.</p><div class="flex flex-col divide-y divide-surface-container-low">${ps.map(p => `<div class="py-gutter-md flex flex-wrap items-start justify-between gap-gutter-sm"><div><div class="font-label text-label-lg">${esc(p.label)}</div><div class="text-body-sm text-on-surface-variant">${esc(p.source)}</div></div><div class="text-right"><div class="font-headline text-title-md tabular">${fmtV(p)} <span class="text-body-sm text-on-surface-variant font-body">${esc(p.unit)}</span></div>${provBadge(p.status)}</div></div>`).join('')}</div>`);
      } catch (e) { toast(e.message, 'bad'); }
    };
  }
  document.addEventListener('DOMContentLoaded', init);
  return { esc, num, kg, rp, date, dateTime, todayISO, badge, provBadge, lotBadge, reqBadge, toast, modal, closeModal, emptyState, errorState, debounce };
})();
