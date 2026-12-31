const API_BASE = ''

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.detail || `خطای سرور (${res.status})`)
  }
  return data
}

export const api = {
  health: () => request('/api/health'),
  getChatHistory: () => request('/api/chat/history'),
  clearChatHistory: () => request('/api/chat/history', { method: 'DELETE' }),
  sendChat: (message, system_prompt) =>
    request('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, system_prompt }),
    }),
  analyzeFile: (file, instruction) => {
    const fd = new FormData()
    fd.append('file', file)
    if (instruction) fd.append('instruction', instruction)
    return request('/api/analyze-file', { method: 'POST', body: fd })
  },
  getRecords: () => request('/api/records'),
  testAI: (payload) =>
    request('/api/settings/test-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
}
