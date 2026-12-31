import { demoFallback } from './mock/demoFallback'

const API_BASE = ''

let lastSource = 'live-backend'
const listeners = new Set()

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

async function request(path, options = {}, fallbackFn = null) {
  try {
    const res = await fetch(`${API_BASE}${path}`, options)
    const contentType = res.headers.get('content-type') || ''
    // If backend isn't running (Vite proxy returns empty 500/502/503/504) or endpoint isn't merged yet (404/405),
    // gracefully fall back to the built-in interactive demo engine.
    if (!res.ok) {
      const isProxyDown =
        [404, 405, 502, 503, 504].includes(res.status) ||
        (res.status === 500 && !contentType.includes('application/json'))
      if (fallbackFn && isProxyDown) {
        setApiSource('demo-preview')
        return await fallbackFn()
      }
      const errData = contentType.includes('application/json')
        ? await res.json().catch(() => ({}))
        : {}
      if (fallbackFn && res.status >= 500 && !errData.detail) {
        setApiSource('demo-preview')
        return await fallbackFn()
      }
      throw new Error(errData.detail || `خطای سرور (${res.status})`)
    }
    const data = await res.json().catch(() => ({}))
    setApiSource('live-backend')
    return data
  } catch (err) {
    if (fallbackFn && (err instanceof TypeError || err.message?.includes('Failed to fetch'))) {
      setApiSource('demo-preview')
      return await fallbackFn()
    }
    throw err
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
  // Health
  health: () =>
    request('/api/health', {}, () => ({
      status: 'ok',
      mode: 'mock',
      ai_model: 'gpt-6.1-terra',
      has_api_key: false,
    })),

  // 1. Workspaces
  getWorkspaces: () => request('/api/workspaces', {}, () => demoFallback.getWorkspaces()),
  switchWorkspace: (workspace_id) =>
    request(
      '/api/workspaces/switch',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace_id }),
      },
      () => demoFallback.switchWorkspace(workspace_id)
    ),

  // 2. Command Center Overview & Briefing
  getOverview: (workspace_id) =>
    request(`/api/overview${qs({ workspace_id })}`, {}, () => demoFallback.getOverview(workspace_id)),
  generateBriefing: (workspace_id) =>
    request(
      '/api/briefing/generate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace_id }),
      },
      () => demoFallback.generateBriefing(workspace_id)
    ),

  // 3. Metrics & Anomalies
  getMetrics: (workspace_id) =>
    request(`/api/metrics${qs({ workspace_id })}`, {}, () => demoFallback.getMetrics(workspace_id)),
  simulateAnomaly: (payload = {}) =>
    request(
      '/api/metrics/simulate-anomaly',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => demoFallback.simulateAnomaly(payload)
    ),
  resetScenario: (workspace_id) =>
    request(
      '/api/metrics/reset-scenario',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace_id }),
      },
      () => demoFallback.resetScenario(workspace_id)
    ),

  // 4. Priority Actions Queue
  getActions: (workspace_id, filters = {}) =>
    request(
      `/api/actions${qs({ workspace_id, ...filters })}`,
      {},
      () => demoFallback.getActions(workspace_id, filters)
    ),
  createAction: (payload) =>
    request(
      '/api/actions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => demoFallback.createAction(payload)
    ),
  updateAction: (id, patch) =>
    request(
      `/api/actions/${id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      },
      () => demoFallback.updateAction(id, patch)
    ),
  reprioritizeActions: (workspace_id) =>
    request(
      '/api/actions/reprioritize',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace_id }),
      },
      () => demoFallback.reprioritizeActions(workspace_id)
    ),

  // 5. Cross-Source Team Notes Correlator
  getTeamNotes: (workspace_id) =>
    request(`/api/context/notes${qs({ workspace_id })}`, {}, () => demoFallback.getTeamNotes(workspace_id)),
  correlateContext: (payload) =>
    request(
      '/api/context/correlate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => demoFallback.correlateContext(payload)
    ),

  // 6. What-If Simulator
  runSimulator: (payload) =>
    request(
      '/api/simulator/run',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => demoFallback.runSimulator(payload)
    ),

  // 7. Contextual Analyst Drawer
  analystChat: (payload) =>
    request(
      '/api/analyst/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => demoFallback.analystChat(payload)
    ),
  getAnalystHistory: (workspace_id) =>
    request(
      `/api/analyst/history${qs({ workspace_id })}`,
      {},
      () => demoFallback.getAnalystHistory(workspace_id)
    ),
  clearAnalystHistory: (workspace_id) =>
    request(
      `/api/analyst/history${qs({ workspace_id })}`,
      { method: 'DELETE' },
      () => demoFallback.clearAnalystHistory(workspace_id)
    ),

  // 8. Data Hygiene Gate
  importData: (file, workspace_name, apply_to_workspace_id) => {
    const fd = new FormData()
    fd.append('file', file)
    if (workspace_name) fd.append('workspace_name', workspace_name)
    if (apply_to_workspace_id) fd.append('apply_to_workspace_id', apply_to_workspace_id)
    return request('/api/data/import', { method: 'POST', body: fd }, () =>
      demoFallback.importData(file, workspace_name)
    )
  },
  getDataSamples: () =>
    request('/api/data/samples', {}, () => ({
      samples: [
        { filename: 'sample-sales-dirty-iran.csv', label: 'فایل فروش کثیف فارسی (CSV)' },
        { filename: 'sample-team-messages.txt', label: 'پیام‌های نمونه تیم (تلگرام/واتساپ)' },
      ],
    })),

  // 9. Executive Reports
  getReports: (workspace_id) =>
    request(`/api/reports${qs({ workspace_id })}`, {}, () => demoFallback.getReports(workspace_id)),
  createReport: (payload) =>
    request(
      '/api/reports',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => demoFallback.createReport(payload)
    ),
  getReportById: (id) => request(`/api/reports/${id}`),

  // 10. Settings & Privacy Shield
  getSettings: (workspace_id) =>
    request(`/api/settings${qs({ workspace_id })}`, {}, () => demoFallback.getSettings(workspace_id)),
  updateSettings: (payload) =>
    request(
      '/api/settings',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => demoFallback.updateSettings(payload)
    ),
  getPrivacyPreview: (workspace_id) =>
    request(
      `/api/settings/privacy-preview${qs({ workspace_id })}`,
      {},
      () => demoFallback.getPrivacyPreview(workspace_id)
    ),
  testAI: (payload) =>
    request(
      '/api/settings/test-ai',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      () => ({ ok: false, detail: 'بک‌اند در حالت پیش‌نمایش آفلاین است؛ پس از اجرای FastAPI تست زنده فعال می‌شود.' })
    ),
}
