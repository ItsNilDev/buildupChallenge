import React, { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  Activity,
  Bot,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Loader2,
  Send,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from './api'

const DEMO_CHART_DATA = [
  { name: 'شنبه', value: 42, smart: 61 },
  { name: 'یک‌شنبه', value: 58, smart: 75 },
  { name: 'دوشنبه', value: 51, smart: 79 },
  { name: 'سه‌شنبه', value: 69, smart: 88 },
  { name: 'چهارشنبه', value: 74, smart: 94 },
  { name: 'پنج‌شنبه', value: 86, smart: 98 },
]

export default function App() {
  const [tab, setTab] = useState('dashboard')
  const [health, setHealth] = useState(null)
  const [messages, setMessages] = useState([])
  const [records, setRecords] = useState([])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)

  const [selectedFile, setSelectedFile] = useState(null)
  const [fileInstruction, setFileInstruction] = useState(
    'نکات کلیدی، ریسک‌های مهم و ۳ پیشنهاد عملی از این فایل استخراج کن.'
  )
  const [fileResult, setFileResult] = useState(null)
  const [fileLoading, setFileLoading] = useState(false)

  const [testForm, setTestForm] = useState({
    base_url: 'https://api.avalai.ir/v1',
    model: 'gpt-4o-mini',
    api_key: '',
  })
  const [testResult, setTestResult] = useState(null)
  const [testLoading, setTestLoading] = useState(false)
  const [errorBanner, setErrorBanner] = useState('')

  const chatEndRef = useRef(null)

  async function refreshAll() {
    try {
      const [h, hist, recs] = await Promise.all([
        api.health(),
        api.getChatHistory(),
        api.getRecords(),
      ])
      setHealth(h)
      setMessages(hist.messages || [])
      setRecords(recs.records || [])
      setTestForm((prev) => ({
        ...prev,
        base_url: h.ai_base_url || prev.base_url,
        model: h.ai_model || prev.model,
      }))
      setErrorBanner('')
    } catch (err) {
      setErrorBanner(`اتصال به بک‌اند برقرار نیست: ${err.message}`)
    }
  }

  useEffect(() => {
    refreshAll()
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function handleSendChat(e) {
    e.preventDefault()
    const text = chatInput.trim()
    if (!text || chatLoading) return
    setChatInput('')
    setChatLoading(true)
    setMessages((prev) => [
      ...prev,
      { id: Date.now(), role: 'user', content: text, mode: 'user' },
    ])
    try {
      const res = await api.sendChat(text)
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: res.reply,
          mode: res.mode,
        },
      ])
    } catch (err) {
      setErrorBanner(err.message)
    } finally {
      setChatLoading(false)
    }
  }

  async function handleClearChat() {
    await api.clearChatHistory()
    setMessages([])
  }

  async function handleAnalyzeFile(e) {
    e.preventDefault()
    if (!selectedFile || fileLoading) return
    setFileLoading(true)
    setErrorBanner('')
    try {
      const res = await api.analyzeFile(selectedFile, fileInstruction)
      setFileResult(res)
      const recs = await api.getRecords()
      setRecords(recs.records || [])
    } catch (err) {
      setErrorBanner(err.message)
    } finally {
      setFileLoading(false)
    }
  }

  async function handleTestAI(e) {
    e.preventDefault()
    setTestLoading(true)
    setTestResult(null)
    try {
      const res = await api.testAI(testForm)
      setTestResult(res)
    } catch (err) {
      setTestResult({ ok: false, detail: err.message })
    } finally {
      setTestLoading(false)
    }
  }

  const isLive = health?.mode === 'live'

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-68 bg-slate-900/90 border-b lg:border-b-0 lg:border-l border-slate-800 p-5 flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/20">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-extrabold text-base text-white">BuildUp Starter</h1>
            <p className="text-xs text-slate-400">اسکلت آماده مسابقه AI</p>
          </div>
        </div>

        <nav className="flex lg:flex-col gap-2 overflow-x-auto">
          {[
            { id: 'dashboard', label: 'داشبورد و آمار', icon: LayoutDashboard },
            { id: 'chat', label: 'دستیار هوشمند', icon: Bot },
            { id: 'files', label: 'تحلیل فایل و سند', icon: FileSpreadsheet },
            { id: 'settings', label: 'تنظیمات AvalAI', icon: Settings },
          ].map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-amber-400 text-slate-950 font-bold shadow-md shadow-amber-400/20'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="mt-auto hidden lg:block rounded-2xl bg-slate-950/70 border border-slate-800 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">وضعیت AI</span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold ${
                isLive
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {isLive ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isLive ? 'زنده (Live)' : 'آفلاین (Mock)'}
            </span>
          </div>
          <p className="text-xs text-slate-400 truncate" dir="ltr">
            {health?.ai_model || 'offline-mock'}
          </p>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 p-5 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
        {errorBanner && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-200 flex items-center justify-between gap-4">
            <span>{errorBanner}</span>
            <button
              onClick={refreshAll}
              className="px-3 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-xs font-bold cursor-pointer"
            >
              تلاش مجدد
            </button>
          </div>
        )}

        {/* TAB 1: DASHBOARD */}
        {tab === 'dashboard' && (
          <div className="space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-extrabold text-white">نمای کلی سامانه</h2>
                <p className="text-sm text-slate-400 mt-1">
                  فردا پس از اعلام چالش، تیترها، کارت‌ها و نمودارها را سریع با مسئله اصلی جایگزین می‌کنیم.
                </p>
              </div>
              <button
                onClick={() => setTab('chat')}
                className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold flex items-center gap-2 transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                شروع گفت‌وگو با AI
              </button>
            </header>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'وضعیت موتور AI', value: isLive ? 'متصل به AvalAI' : 'حالت امن آفلاین', accent: 'text-amber-300' },
                { label: 'پیام‌های ثبت‌شده', value: `${messages.length} پیام`, accent: 'text-sky-300' },
                { label: 'اسناد تحلیل‌شده', value: `${records.length} فایل`, accent: 'text-emerald-300' },
                { label: 'دیتابیس لوکال', value: 'SQLite WAL فعال', accent: 'text-violet-300' },
              ].map((card, i) => (
                <div
                  key={i}
                  className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 space-y-2"
                >
                  <p className="text-xs text-slate-400">{card.label}</p>
                  <p className={`text-lg font-extrabold ${card.accent}`}>{card.value}</p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5 text-amber-400" />
                  <h3 className="font-bold text-white">نمودار نمونه (Recharts آماده)</h3>
                </div>
                <span className="text-xs text-slate-400">مقایسه عملکرد عادی vs هوشمند</span>
              </div>
              <div className="h-64 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={DEMO_CHART_DATA}>
                    <defs>
                      <linearGradient id="smartGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                    <YAxis stroke="#94a3b8" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '12px',
                        direction: 'rtl',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="smart"
                      name="با هوش مصنوعی"
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#smartGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      name="حالت پایه"
                      stroke="#38bdf8"
                      strokeWidth={2}
                      fillOpacity={0.1}
                      fill="#38bdf8"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {records.length > 0 && (
              <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 space-y-3">
                <h3 className="font-bold text-white">آخرین فایل‌های تحلیل‌شده</h3>
                <div className="divide-y divide-slate-800">
                  {records.slice(0, 5).map((rec) => (
                    <div key={rec.id} className="py-3 flex items-start justify-between gap-4">
                      <div>
                        <p className="font-bold text-sm text-slate-100">{rec.filename}</p>
                        <p className="text-xs text-slate-400 mt-1">{rec.summary}</p>
                      </div>
                      <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 text-amber-300 shrink-0">
                        {rec.file_type}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: CHAT */}
        {tab === 'chat' && (
          <div className="flex flex-col h-[calc(100vh-5rem)] rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Bot className="w-5 h-5 text-amber-400" />
                <h2 className="font-bold text-white">دستیار هوشمند (چت + حافظه SQLite)</h2>
              </div>
              <button
                onClick={handleClearChat}
                className="text-xs text-slate-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                پاک‌سازی تاریخچه
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.length === 0 && (
                <div className="text-center py-16 text-slate-400 space-y-2">
                  <Sparkles className="w-10 h-10 text-amber-400/70 mx-auto" />
                  <p className="font-medium text-slate-300">پیامی بنویسید تا هوش مصنوعی پاسخ دهد</p>
                  <p className="text-xs">در حالت فعلی ({isLive ? 'زنده' : 'آفلاین Mock'}) بدون خطا تست می‌شود.</p>
                </div>
              )}

              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-start' : 'justify-end'}`}
                >
                  <div
                    className={`max-w-2xl rounded-2xl px-4 py-3 text-sm leading-7 ${
                      m.role === 'user'
                        ? 'bg-amber-400/15 border border-amber-400/30 text-amber-50'
                        : 'bg-slate-800/90 border border-slate-700/70 text-slate-100'
                    }`}
                  >
                    <div className="markdown-body">
                      <ReactMarkdown>{m.content}</ReactMarkdown>
                    </div>
                  </div>
                </div>
              ))}
              {chatLoading && (
                <div className="flex justify-end">
                  <div className="rounded-2xl bg-slate-800 px-4 py-3 text-sm text-slate-300 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                    در حال پردازش...
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSendChat}
              className="p-4 border-t border-slate-800 bg-slate-950/60 flex gap-3"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="سوال یا دستور خود را بنویسید..."
                className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                ارسال
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: FILE ANALYZER */}
        {tab === 'files' && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5 text-amber-400" />
                <h2 className="text-lg font-bold text-white">
                  آپلود و تحلیل هوشمند فایل (PDF / Excel / CSV / تصویر / متن)
                </h2>
              </div>

              <form onSubmit={handleAnalyzeFile} className="space-y-4">
                <label className="block border-2 border-dashed border-slate-700 hover:border-amber-400/70 rounded-2xl p-6 text-center cursor-pointer transition">
                  <Upload className="w-8 h-8 text-amber-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-200">
                    {selectedFile ? selectedFile.name : 'برای انتخاب فایل کلیک کنید'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    پشتیبانی از PDF، اکسل (xlsx)، CSV، عکس و متن (تا ۱۵ مگابایت)
                  </p>
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.csv,.xlsx,.xls,.txt,.json,.md,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                </label>

                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">
                    دستورالعمل تحلیل برای هوش مصنوعی:
                  </label>
                  <textarea
                    rows={2}
                    value={fileInstruction}
                    onChange={(e) => setFileInstruction(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!selectedFile || fileLoading}
                  className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer"
                >
                  {fileLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  تحلیل هوشمند فایل
                </button>
              </form>
            </div>

            {fileResult && (
              <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-extrabold text-lg text-white">{fileResult.filename}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      حالت: {fileResult.mode} · زمان پاسخ: {fileResult.latency_ms}ms
                    </p>
                  </div>
                  <div className="px-4 py-2 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 font-extrabold text-lg">
                    امتیاز: {fileResult.analysis.score} / 100
                  </div>
                </div>

                <p className="text-sm leading-7 text-slate-200 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
                  {fileResult.analysis.summary}
                </p>

                <div className="grid md:grid-cols-3 gap-4">
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4 space-y-2">
                    <h4 className="font-bold text-sm text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> نکات کلیدی
                    </h4>
                    <ul className="text-xs text-slate-200 space-y-1.5 list-disc pr-4">
                      {(fileResult.analysis.highlights || []).map((x, i) => (
                        <li key={i}>{x}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 space-y-2">
                    <h4 className="font-bold text-sm text-rose-300 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" /> ریسک‌ها و هشدارها
                    </h4>
                    <ul className="text-xs text-slate-200 space-y-1.5 list-disc pr-4">
                      {(fileResult.analysis.risks || []).map((x, i) => (
                        <li key={i}>{x}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 p-4 space-y-2">
                    <h4 className="font-bold text-sm text-sky-300 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" /> پیشنهادهای عملی
                    </h4>
                    <ul className="text-xs text-slate-200 space-y-1.5 list-disc pr-4">
                      {(fileResult.analysis.recommendations || []).map((x, i) => (
                        <li key={i}>{x}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SETTINGS */}
        {tab === 'settings' && (
          <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-6 space-y-5 max-w-2xl">
            <div>
              <h2 className="text-lg font-bold text-white">تست اتصال AvalAI / OpenAI-Compatible</h2>
              <p className="text-xs text-slate-400 mt-1">
                فردا وقتی کلید API گرفتید، اینجا فوری تست کنید و سپس در فایل{' '}
                <code className="text-amber-300" dir="ltr">backend/.env</code> قرار دهید و{' '}
                <code className="text-amber-300" dir="ltr">MOCK_MODE=false</code> بگذارید.
              </p>
            </div>

            <form onSubmit={handleTestAI} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Base URL</label>
                <input
                  type="text"
                  dir="ltr"
                  value={testForm.base_url}
                  onChange={(e) => setTestForm({ ...testForm, base_url: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">نام مدل (مثلاً gpt-4o-mini یا gemini-2.5-flash)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={testForm.model}
                  onChange={(e) => setTestForm({ ...testForm, model: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">API Key (برای تست لحظه‌ای)</label>
                <input
                  type="password"
                  dir="ltr"
                  placeholder="aa-..."
                  value={testForm.api_key}
                  onChange={(e) => setTestForm({ ...testForm, api_key: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={testLoading}
                className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer"
              >
                {testLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                تست اتصال زنده
              </button>
            </form>

            {testResult && (
              <div
                className={`rounded-xl p-4 text-sm border ${
                  testResult.ok
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                }`}
              >
                {testResult.ok ? (
                  <p>
                    متصل شد! پاسخ مدل: <strong>{testResult.reply}</strong> ({testResult.latency_ms}ms)
                  </p>
                ) : (
                  <p>خطا: {testResult.detail}</p>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
