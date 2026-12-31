const API_BASE = ''
const DEFAULT_TIMEOUT_MS = 25000

let lastSource = 'live-backend'
const listeners = new Set()
let cachedFallbackPromise = null

export function getApiSource() {
  return lastSource
}

export function onApiSourceChange(cb) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

function setApiSource(src) {
  if (lastSource !== src) {
    lastSource = src
    listeners.forEach((cb) => cb(src))
  }
}

async function getDemoFallback() {
  if (!cachedFallbackPromise) {
    cachedFallbackPromise = import('./mock/demoFallback').then((m) => m.demoFallback)
  }
  return cachedFallbackPromise
}

function formatApiErrorDetail(errData, status) {
  const detail = errData?.detail
  if (typeof detail === 'string' && detail.trim()) return detail
  if (Array.isArray(detail) && detail.length > 0) {
    const msgs = detail.slice(0, 2).map((item) => {
      if (typeof item === 'string') return item
      const field = Array.isArray(item?.loc) ? item.loc[item.loc.length - 1] : ''
      const msg = item?.msg || 'مقدار نامعتبر'
      return field ? `فیلد ${field}: ${msg}` : msg
    })
    return `خطای اعتبارسنجی ورودی — ${msgs.join(' | ')}`
  }
  if (detail && typeof detail === 'object') {
    return detail.message || `خطای سرور (${status})`
  }
  return `خطای سرور (${status})`
}

async function request(path, options = {}, fallbackFn = null, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController()
  const externalSignal = options.signal
  let timedOut = false

  const onExternalAbort = () => controller.abort()
  if (externalSignal) {
    if (externalSignal.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true })
  }

  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  try {
    const res = await fetch(`${API_BASE}${path}`, { ...options, signal: controller.signal })
    const contentType = res.headers.get('content-type') || ''
    if (!res.ok) {
      // Only fall back to offline demo on gateway/proxy outage (502/503/504), NEVER on real 404/405/422!
      const isProxyDown =
        [502, 503, 504].includes(res.status) ||
        (res.status === 500 && !contentType.includes('application/json'))
      if (fallbackFn && isProxyDown) {
        setApiSource('demo-preview')
        const fb = await getDemoFallback()
        return await fallbackFn(fb)
      }
      const errData = contentType.includes('application/json')
        ? await res.json().catch(() => ({}))
        : {}
      throw new Error(formatApiErrorDetail(errData, res.status))
    }
    const data = await res.json().catch(() => ({}))
    setApiSource('live-backend')
    return data
  } catch (err) {
    if (err?.name === 'AbortError' && !timedOut) {
      throw err
    }
    const isNetworkErr =
      timedOut ||
      err instanceof TypeError ||
      String(err?.message || '').includes('Failed to fetch')
    if (fallbackFn && isNetworkErr) {
      setApiSource('demo-preview')
      const fb = await getDemoFallback()
      return await fallbackFn(fb)
    }
    if (timedOut) {
      throw new Error('زمان پاسخ سرور به پایان رسید. لطفاً مجدداً تلاش کنید.')
    }
    throw err
  } finally {
    clearTimeout(timer)
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort)
    }
  }
}

function qs(params = {}) {
  const sp = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v))
  })
  const s = sp.toString()
  return s ? `?${s}` : ''
}

export const api = {
  // ===== Operational ERP, Logistics, Finance, Inventory & Entry Studio =====
  getOpsDashboard: (role = 'ceo', opts = {}) =>
    request(`/api/dashboard${qs({ role })}`, opts),
  executeOpsAction: (actionId, note = '') =>
    request(`/api/ops/actions/${encodeURIComponent(actionId)}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note }),
    }),
  addInvoiceEntry: (payload) =>
    request('/api/entries/invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  addCheckEntry: (payload) =>
    request('/api/entries/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  upsertInventoryEntry: (payload) =>
    request('/api/entries/inventory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  addShipmentEntry: (payload) =>
    request('/api/entries/shipment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateShipment: (shipmentId, payload) =>
    request(`/api/shipments/${encodeURIComponent(shipmentId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  settleCheck: (checkId) =>
    request(`/api/checks/${encodeURIComponent(checkId)}/settle`, { method: 'PATCH' }),
  payInvoice: (invoiceId) =>
    request(`/api/invoices/${encodeURIComponent(invoiceId)}/pay`, { method: 'PATCH' }),
  markMessageRead: (messageId) =>
    request(`/api/messages/${encodeURIComponent(messageId)}/read`, { method: 'POST' }),
  markAllMessagesRead: () => request('/api/messages/read-all', { method: 'POST' }),
  simulateOpsEvent: (event_type) =>
    request('/api/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_type }),
    }),
  uploadOpsCsv: (file) => {
    const fd = new FormData()
    fd.append('file', file)
    return request('/api/upload-csv', { method: 'POST', body: fd })
  },
  resetOpsDemo: () => request('/api/reset', { method: 'POST' }),
  askOpsAssistant: (question) =>
    request('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    }),

  // ===== ModirYar AI Analytics, Smart Analyst, Simulator, Reports & Privacy Shield =====
  health: () =>
    request('/api/health', {}, () => ({
      status: 'ok',
      mode: 'mock',
      ai_model: 'gpt-6.1-terra',
      has_api_key: false,
    })),
  getWorkspaces: (opts = {}) =>
    request('/api/workspaces', opts, (fb) => fb.getWorkspaces()),
  switchWorkspace: (workspace_id) =>
    request(
      '/api/workspaces/switch',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace_id }),
      },
      (fb) => fb.switchWorkspace(workspace_id)
    ),
  getOverview: (workspace_id, opts = {}) =>
    request(`/api/overview${qs({ workspace_id })}`, opts, (fb) => fb.getOverview(workspace_id)),
  generateBriefing: (workspace_id) =>
    request(
      '/api/briefing/generate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace_id }),
      },
      (fb) => fb.generateBriefing(workspace_id)
    ),
  getMetrics: (workspace_id, opts = {}) =>
    request(`/api/metrics${qs({ workspace_id })}`, opts, (fb) => fb.getMetrics(workspace_id)),
  simulateAnomaly: (payload = {}) =>
    request(
      '/api/metrics/simulate-anomaly',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      (fb) => fb.simulateAnomaly(payload)
    ),
  resetScenario: (workspace_id) =>
    request(
      '/api/metrics/reset-scenario',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace_id }),
      },
      (fb) => fb.resetScenario(workspace_id)
    ),
  getActions: (workspace_id, filters = {}, opts = {}) =>
    request(
      `/api/actions${qs({ workspace_id, ...filters })}`,
      opts,
      (fb) => fb.getActions(workspace_id, filters)
    ),
  createAction: (payload) =>
    request(
      '/api/actions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      (fb) => fb.createAction(payload)
    ),
  updateAction: (id, patch, workspace_id) =>
    request(
      `/api/actions/${id}${qs({ workspace_id })}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      },
      (fb) => fb.updateAction(id, patch)
    ),
  reprioritizeActions: (workspace_id) =>
    request(
      '/api/actions/reprioritize',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace_id }),
      },
      (fb) => fb.reprioritizeActions(workspace_id)
    ),
  getTeamNotes: (workspace_id) =>
    request(`/api/context/notes${qs({ workspace_id })}`, {}, (fb) => fb.getTeamNotes(workspace_id)),
  correlateContext: (payload) =>
    request(
      '/api/context/correlate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      (fb) => fb.correlateContext(payload)
    ),
  runSimulator: (payload, opts = {}) =>
    request(
      '/api/simulator/run',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        ...opts,
      },
      (fb) => fb.runSimulator(payload)
    ),
  analystChat: (payload, opts = {}) =>
    request(
      '/api/analyst/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        ...opts,
      },
      (fb) => fb.analystChat(payload),
      30000
    ),
  getAnalystHistory: (workspace_id, opts = {}) =>
    request(
      `/api/analyst/history${qs({ workspace_id })}`,
      opts,
      (fb) => fb.getAnalystHistory(workspace_id)
    ),
  clearAnalystHistory: (workspace_id) =>
    request(
      `/api/analyst/history${qs({ workspace_id })}`,
      { method: 'DELETE' },
      (fb) => fb.clearAnalystHistory(workspace_id)
    ),
  importData: (file, workspace_name, apply_to_workspace_id) => {
    const fd = new FormData()
    fd.append('file', file)
    if (workspace_name) fd.append('workspace_name', workspace_name)
    if (apply_to_workspace_id) fd.append('apply_to_workspace_id', apply_to_workspace_id)
    return request('/api/data/import', { method: 'POST', body: fd }, (fb) =>
      fb.importData(file, workspace_name)
    )
  },
  getDataSamples: () =>
    request('/api/data/samples', {}, () => ({
      samples: [
        { filename: 'sample-sales-dirty-iran.csv', title: 'فایل فروش کثیف فارسی (CSV)' },
        { filename: 'sample-team-messages.txt', title: 'پیام‌های نمونه تیم' },
      ],
    })),
  getReports: (workspace_id, opts = {}) =>
    request(`/api/reports${qs({ workspace_id })}`, opts, (fb) => fb.getReports(workspace_id)),
  createReport: (payload) =>
    request(
      '/api/reports',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      (fb) => fb.createReport(payload)
    ),
  getReportById: (id, workspace_id, opts = {}) =>
    request(`/api/reports/${id}${qs({ workspace_id })}`, opts),
  getSettings: (workspace_id) =>
    request(`/api/settings${qs({ workspace_id })}`, {}, (fb) => fb.getSettings(workspace_id)),
  updateSettings: (payload) =>
    request(
      '/api/settings',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      (fb) => fb.updateSettings(payload)
    ),
  getPrivacyPreview: (workspace_id) =>
    request(
      `/api/settings/privacy-preview${qs({ workspace_id })}`,
      {},
      (fb) => fb.getPrivacyPreview(workspace_id)
    ),
  testAI: (payload) =>
    request(
      '/api/settings/test-ai',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activate: false, ...payload }),
      },
      () => ({ ok: false, detail: 'بک‌اند در دسترس نیست.' })
    ),
  activateAI: (payload) =>
    request(
      '/api/settings/activate-ai',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, activate: true }),
      },
      () => ({ ok: false, detail: 'بک‌اند در دسترس نیست.' })
    ),
}
