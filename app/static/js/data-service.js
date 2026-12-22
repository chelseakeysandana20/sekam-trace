/* =====================================================================
 * DATA SERVICE: satu-satunya pintu data untuk UI (API-first).
 * Tidak ada fallback diam-diam ke MockBackend saat API gagal.
 * ===================================================================== */
const USE_MOCK_DATA = false;

async function apiFetch(path, options = {}) {
  let res;
  try {
    res = await fetch('/api' + path, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
  } catch (e) {
    throw new Error('Tidak dapat terhubung ke server Flask.');
  }

  let body = null;
  try { body = await res.json(); } catch (e) { /* body kosong */ }

  if (!res.ok) {
    const msg = (body && (body.message || body.error)) || `Permintaan gagal (${res.status})`;
    throw new Error(msg);
  }
  return body;
}

const post = (path, data) => apiFetch(path, { method: 'POST', body: JSON.stringify(data || {}) });

const DataService = {
  useMock: USE_MOCK_DATA,
  getParameters: () => apiFetch('/parameters'),
  getMills: () => apiFetch('/mills'),
  getSupplies: () => apiFetch('/supplies'),
  getSupply: id => apiFetch(`/supplies/${encodeURIComponent(id)}`),
  createSupply: p => post('/supplies', p),
  releaseSupply: id => post(`/supplies/${encodeURIComponent(id)}/release`, {}),
  getTraceability: id => apiFetch(`/supplies/${encodeURIComponent(id)}/traceability`),
  getSummary: () => apiFetch('/dashboard/summary'),
  getAggregation: () => apiFetch('/dashboard/aggregation'),
  getDemands: () => apiFetch('/demands'),
  simulateDemand: p => post('/demands/simulate', p),
  createDemand: p => post('/demands', p),
  demandAction: (id, action) => {
    const routeAction = action === 'rematch' ? 'allocate' : action;
    return post(`/demands/${encodeURIComponent(id)}/${routeAction}`, {});
  },
  getActivities: () => apiFetch('/dashboard/activities'),
};