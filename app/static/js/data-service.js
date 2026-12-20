/* =====================================================================
 * DATA SERVICE: satu-satunya pintu data untuk UI.
 * Ubah USE_MOCK_DATA ke false saat backend siap. Setiap fungsi punya
 * padanan endpoint (lihat docs/INTEGRASI_API.md). Endpoint BELUM
 * dikonfirmasi dengan backend, jangan dianggap sudah tersedia.
 * ===================================================================== */
const USE_MOCK_DATA = true;

async function apiFetch(path, options = {}) {
  let res;
  try {
    res = await fetch('/api' + path, { headers: { 'Content-Type': 'application/json' }, ...options });
  } catch (e) { throw new Error('Tidak dapat terhubung ke server.'); }
  let body = null;
  try { body = await res.json(); } catch (e) { /* body kosong */ }
  // TODO(backend): sepakati struktur error response. Sementara dibaca dari message/error.
  if (!res.ok) throw new Error((body && (body.message || body.error)) || `Permintaan gagal (${res.status})`);
  return body;
}
const viaMock = fn => new Promise((resolve, reject) => setTimeout(() => { try { resolve(fn()); } catch (e) { reject(e); } }, 150));
const post = (path, data) => apiFetch(path, { method: 'POST', body: JSON.stringify(data || {}) });

const DataService = {
  useMock: USE_MOCK_DATA,
  getParameters: () => USE_MOCK_DATA ? viaMock(() => MockBackend.getParameters()) : apiFetch('/parameters'),                 // BELUM ADA
  getMills: () => USE_MOCK_DATA ? viaMock(() => MockBackend.getMills()) : apiFetch('/mills'),                                // BELUM ADA
  getSupplies: () => USE_MOCK_DATA ? viaMock(() => MockBackend.getSupplies()) : apiFetch('/supplies'),
  getSupply: id => USE_MOCK_DATA ? viaMock(() => MockBackend.getSupply(id)) : apiFetch(`/supplies/${encodeURIComponent(id)}`),
  createSupply: p => USE_MOCK_DATA ? viaMock(() => MockBackend.createSupply(p)) : post('/supplies', p),
  releaseSupply: id => USE_MOCK_DATA ? viaMock(() => MockBackend.releaseSupply(id)) : apiFetch(`/supplies/${encodeURIComponent(id)}/release`, { method: 'PATCH' }), // BELUM ADA
  getTraceability: id => USE_MOCK_DATA ? viaMock(() => MockBackend.getTraceability(id)) : apiFetch(`/supplies/${encodeURIComponent(id)}/traceability`),
  getSummary: () => USE_MOCK_DATA ? viaMock(() => MockBackend.summary()) : apiFetch('/dashboard/summary'),
  getAggregation: () => USE_MOCK_DATA ? viaMock(() => MockBackend.aggregation()) : apiFetch('/dashboard/aggregation'),
  getDemands: () => USE_MOCK_DATA ? viaMock(() => MockBackend.getDemands()) : apiFetch('/demands'),
  simulateDemand: p => USE_MOCK_DATA ? viaMock(() => MockBackend.simulate(p)) : post('/demands/simulate', p),                 // BELUM ADA
  createDemand: p => USE_MOCK_DATA ? viaMock(() => MockBackend.createDemand(p)) : post('/demands', p),
  // action: approve | reject | advance | rematch. approve/reject/advance BELUM ADA; rematch ≈ allocate
  demandAction: (id, action) => USE_MOCK_DATA ? viaMock(() => MockBackend.demandAction(id, action))
    : post(`/demands/${encodeURIComponent(id)}/${action === 'rematch' ? 'allocate' : action}`),
  getActivities: () => USE_MOCK_DATA ? viaMock(() => MockBackend.activities()) : apiFetch('/dashboard/activities')              // BELUM ADA
};
