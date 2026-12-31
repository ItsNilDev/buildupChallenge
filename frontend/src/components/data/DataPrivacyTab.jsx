import React, { useCallback, useEffect, useState } from 'react'
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeftRight,
  CalendarClock,
  CheckCircle2,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  Flame,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wifi,
  Zap,
} from 'lucide-react'

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']

function toFaDigits(value) {
  if (value === null || value === undefined) return '—'
  return String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)])
}

async function apiRequest(path, options = {}) {
  const res = await fetch(path, options)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.detail || `خطای سرور (${res.status})`)
  }
  return data
}

const DEFAULT_SAMPLES = [
  {
    filename: 'sample-sales-dirty-iran.csv',
    title: 'فایل فروش کثیف ایرانی (CSV)',
    description: 'ارقام فارسی، ي/ك عربی، ریال/تومان ترکیبی، ردیف تکراری و سلول خالی',
  },
  {
    filename: 'sample-team-messages.txt',
    title: 'پیام‌های تیم در تلگرام و بله (TXT)',
    description: '۳ پیام واقعی تیم فنی، انبار و پشتیبانی برای تست ادغام پیام تیم',
  },
]

const SIMULATE_METRICS = [
  { key: 'revenue', label: 'فروش روزانه (revenue)' },
  { key: 'conversion_rate', label: 'نرخ تبدیل وب‌سایت (conversion_rate)' },
  { key: 'orders_count', label: 'تعداد سفارش روزانه (orders_count)' },
  { key: 'support_response_min', label: 'زمان پاسخگویی پشتیبانی (support_response_min)' },
]

function QualityGauge({ score = 0 }) {
  const safe = Math.max(0, Math.min(100, Math.round(Number(score) || 0)))
  const radius = 38
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference - (safe / 100) * circumference
  const stroke = safe >= 85 ? '#34d399' : safe >= 65 ? '#fbbf24' : '#fb7185'
  const textCls = safe >= 85 ? 'text-emerald-300' : safe >= 65 ? 'text-amber-300' : 'text-rose-300'
  const label = safe >= 85 ? 'عالی و تمیز' : safe >= 65 ? 'نیازمند اصلاح جزئی' : 'داده آشفته (اصلاح خودکار)'

  return (
    <div className="flex items-center gap-4">
      <div className="relative w-24 h-24 shrink-0">
        <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
          <circle cx="48" cy="48" r={radius} fill="none" stroke="#1e293b" strokeWidth="8" />
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke={stroke}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`text-2xl font-extrabold tabular-nums ${textCls}`}>{toFaDigits(safe)}</span>
          <span className="text-[10px] text-slate-400">از ۱۰۰</span>
        </div>
      </div>
      <div className="space-y-1">
        <div className="text-xs text-slate-400">نمره کیفیت داده (Data Quality)</div>
        <div className={`text-base font-extrabold ${textCls}`}>{label}</div>
        <p className="text-[11px] text-slate-400 leading-5">
          ارقام فارسی، واحد ریال/تومان، ردیف‌های تکراری و سلول‌های خالی به‌صورت خودکار بررسی و پاک‌سازی شدند.
        </p>
      </div>
    </div>
  )
}

export default function DataPrivacyTab({
  workspaceId,
  workspace,
  overview,
  onDataChanged,
  onSettingsChanged,
  onWorkspaceSwitch,
  onSwitchWorkspace,
  onWorkspaceChange,
  onRefresh,
  onNotify,
}) {
  const triggerRefresh = (payload) => {
    onDataChanged?.(payload)
    onRefresh?.(payload)
  }
  const triggerSwitch = (nextId) => {
    if (!nextId) return
    if (onWorkspaceSwitch) onWorkspaceSwitch(nextId)
    else if (onSwitchWorkspace) onSwitchWorkspace(nextId)
    else if (onWorkspaceChange) onWorkspaceChange(nextId)
  }

  // Dynamic Simulate Anomaly options from active scenario's live KPIs
  const metricOptions =
    Array.isArray(overview?.kpis) && overview.kpis.length > 0
      ? overview.kpis.map((k) => ({ key: k.key, label: `${k.title} (${k.key})` }))
      : SIMULATE_METRICS

  // Upload & Data Hygiene state
  const [selectedFile, setSelectedFile] = useState(null)
  const [customWorkspaceName, setCustomWorkspaceName] = useState('')
  const [applyToCurrent, setApplyToCurrent] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [importResult, setImportResult] = useState(null)
  const [samples, setSamples] = useState(DEFAULT_SAMPLES)

  // Live Crisis Simulator state
  const [simMetric, setSimMetric] = useState(metricOptions[0]?.key || 'revenue')
  const [simDropPct, setSimDropPct] = useState(30)
  const [simLoading, setSimLoading] = useState(false)
  const [resetLoading, setResetLoading] = useState(false)
  const [simResult, setSimResult] = useState(null)

  useEffect(() => {
    if (metricOptions.length > 0 && !metricOptions.some((m) => m.key === simMetric)) {
      setSimMetric(metricOptions[0].key)
    }
  }, [workspaceId, overview?.kpis])

  // Settings & Privacy Shield state
  const [settingsForm, setSettingsForm] = useState({
    iran_weekend_aware: workspace?.iran_weekend_aware ?? true,
    privacy_masking: workspace?.privacy_masking ?? true,
    anomaly_sensitivity: workspace?.anomaly_sensitivity ?? 1.8,
    ai_model: 'gpt-4o-mini',
  })
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('')
  const [privacyPreview, setPrivacyPreview] = useState(null)
  const [loadingPreview, setLoadingPreview] = useState(false)

  // AvalAI Live Connection Test state
  const [showAiTest, setShowAiTest] = useState(false)
  const [aiTestForm, setAiTestForm] = useState({
    base_url: 'https://api.avalai.ir/v1',
    model: 'gpt-4o-mini',
    api_key: '',
  })
  const [aiTesting, setAiTesting] = useState(false)
  const [aiTestResult, setAiTestResult] = useState(null)

  const [errorBanner, setErrorBanner] = useState('')

  const loadSettingsAndPreview = useCallback(async () => {
    const qs = workspaceId ? `?workspace_id=${encodeURIComponent(workspaceId)}` : ''
    setLoadingPreview(true)
    try {
      const [settingsRes, previewRes, samplesRes] = await Promise.allSettled([
        apiRequest(`/api/settings${qs}`),
        apiRequest(`/api/settings/privacy-preview${qs}`),
        apiRequest('/api/data/samples'),
      ])
      if (settingsRes.status === 'fulfilled' && settingsRes.value) {
        const raw = settingsRes.value
        const s = raw.workspace || raw.settings || raw
        const aiModel = raw.ai?.model || raw.ai_model || s.ai_model
        setSettingsForm((prev) => ({
          iran_weekend_aware: s.iran_weekend_aware ?? raw.iran_weekend_aware ?? prev.iran_weekend_aware,
          privacy_masking: s.privacy_masking ?? raw.privacy_masking ?? prev.privacy_masking,
          anomaly_sensitivity: Number(s.anomaly_sensitivity ?? raw.anomaly_sensitivity ?? prev.anomaly_sensitivity),
          ai_model: aiModel || prev.ai_model,
        }))
        if (aiModel) {
          setAiTestForm((prev) => ({ ...prev, model: aiModel }))
        }
      }
      if (previewRes.status === 'fulfilled' && previewRes.value) {
        setPrivacyPreview(previewRes.value)
      }
      if (samplesRes.status === 'fulfilled' && samplesRes.value) {
        const list = Array.isArray(samplesRes.value) ? samplesRes.value : samplesRes.value.samples || samplesRes.value.files
        if (Array.isArray(list) && list.length > 0) {
          setSamples(list)
        }
      }
    } finally {
      setLoadingPreview(false)
    }
  }, [workspaceId])

  useEffect(() => {
    loadSettingsAndPreview()
  }, [loadSettingsAndPreview])

  async function importFileObject(fileObj) {
    if (!fileObj || uploading) return
    setUploading(true)
    setErrorBanner('')
    try {
      const fd = new FormData()
      fd.append('file', fileObj)
      if (customWorkspaceName.trim()) {
        fd.append('workspace_name', customWorkspaceName.trim())
      }
      if (applyToCurrent && workspaceId) {
        fd.append('apply_to_workspace_id', workspaceId)
      }
      const res = await apiRequest('/api/data/import', {
        method: 'POST',
        body: fd,
      })
      setImportResult(res)
      triggerRefresh(res)
      if (!applyToCurrent && res?.workspace?.id) {
        triggerSwitch(res.workspace.id)
      }
      onNotify?.('فایل با موفقیت پاک‌سازی و وارد سامانه شد.')
    } catch (err) {
      setErrorBanner(`خطا در ورود و پاک‌سازی فایل: ${err.message}`)
    } finally {
      setUploading(false)
    }
  }

  async function handleFileUploadSubmit(e) {
    e.preventDefault()
    await importFileObject(selectedFile)
  }

  async function handleQuickDemoDirtyUpload() {
    setUploading(true)
    setErrorBanner('')
    try {
      const res = await fetch('/api/data/samples/sample-sales-dirty-iran.csv')
      if (!res.ok) throw new Error('فایل نمونه از سرور دریافت نشد.')
      const blob = await res.blob()
      const demoFile = new File([blob], 'sample-sales-dirty-iran.csv', { type: 'text/csv' })
      setSelectedFile(demoFile)
      setUploading(false)
      await importFileObject(demoFile)
    } catch (err) {
      setUploading(false)
      setErrorBanner(err.message)
    }
  }

  async function handleSimulateAnomaly() {
    if (simLoading) return
    setSimLoading(true)
    setErrorBanner('')
    try {
      const payload = {
        metric_key: simMetric,
        drop_percent: Number(simDropPct),
      }
      if (workspaceId) payload.workspace_id = workspaceId
      const res = await apiRequest('/api/metrics/simulate-anomaly', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      setSimResult({ type: 'simulated', data: res })
      triggerRefresh(res)
      onNotify?.('بحران تستی تزریق شد و امتیاز سلامت به‌روزرسانی گردید.')
    } catch (err) {
      setErrorBanner(`خطا در تزریق بحران تستی: ${err.message}`)
    } finally {
      setSimLoading(false)
    }
  }

  async function handleResetScenario() {
    if (resetLoading) return
    setResetLoading(true)
    setErrorBanner('')
    try {
      const payload = workspaceId ? { workspace_id: workspaceId } : {}
      const res = await apiRequest('/api/metrics/reset-scenario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      setSimResult({ type: 'reset', data: res })
      triggerRefresh(res)
      onNotify?.('داده‌های سناریوی دمو به حالت اولیه بازنشانی شد.')
    } catch (err) {
      setErrorBanner(`خطا در بازنشانی سناریو: ${err.message}`)
    } finally {
      setResetLoading(false)
    }
  }

  async function handleSaveSettings(nextOverrides = null) {
    const next = nextOverrides ? { ...settingsForm, ...nextOverrides } : settingsForm
    setSettingsForm(next)
    setSavingSettings(true)
    setSettingsSavedMsg('')
    setErrorBanner('')
    try {
      const payload = {
        anomaly_sensitivity: Number(next.anomaly_sensitivity),
        iran_weekend_aware: Boolean(next.iran_weekend_aware),
        privacy_masking: Boolean(next.privacy_masking),
        ai_model: next.ai_model,
      }
      if (workspaceId) payload.workspace_id = workspaceId
      const updated = await apiRequest('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      setSettingsSavedMsg('تنظیمات ذخیره شد و موتور ریاضی به‌روز گردید.')
      setTimeout(() => setSettingsSavedMsg(''), 3000)
      onSettingsChanged?.(updated)
      triggerRefresh(updated)

      const qs = workspaceId ? `?workspace_id=${encodeURIComponent(workspaceId)}` : ''
      const preview = await apiRequest(`/api/settings/privacy-preview${qs}`).catch(() => null)
      if (preview) setPrivacyPreview(preview)
    } catch (err) {
      setErrorBanner(`خطا در ذخیره تنظیمات: ${err.message}`)
    } finally {
      setSavingSettings(false)
    }
  }

  async function handleTestAiConnection(e) {
    e.preventDefault()
    setAiTesting(true)
    setAiTestResult(null)
    try {
      const res = await apiRequest('/api/settings/test-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(aiTestForm),
      })
      setAiTestResult(res)
    } catch (err) {
      setAiTestResult({ ok: false, detail: err.message })
    } finally {
      setAiTesting(false)
    }
  }

  const hygiene = importResult?.hygiene

  return (
    <div className="space-y-6" dir="rtl">
      {errorBanner && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner('')}
            className="px-2.5 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 font-bold cursor-pointer"
          >
            بستن
          </button>
        </div>
      )}

      {/* =====================================================================
          SECTION 1: DATA HYGIENE GATE & CSV/EXCEL IMPORT
         ===================================================================== */}
      <section className="rounded-2xl bg-slate-900/85 border border-slate-800 p-5 lg:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-500/35 text-sky-300 flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">دروازه سلامت داده و آپلود فایل (Data Hygiene Gate)</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                پاک‌سازی خودکار ارقام فارسی، حروف عربی، تبدیل ریال به تومان، حذف ردیف‌های تکراری و نگاشت هوشمند ستون‌ها
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleQuickDemoDirtyUpload}
            disabled={uploading}
            className="px-4 py-2.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 text-xs font-extrabold flex items-center gap-2 transition cursor-pointer"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            تست سریع روی فایل کثیف فارسی دمو
          </button>
        </div>

        {/* Downloadable Sample Files Strip */}
        <div className="grid md:grid-cols-2 gap-3">
          {samples.map((s) => (
            <div
              key={s.filename}
              className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">{s.title || s.filename}</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{s.description}</p>
              </div>
              <a
                href={`/api/data/samples/${encodeURIComponent(s.filename)}`}
                download={s.filename}
                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold flex items-center gap-1.5 shrink-0 transition"
              >
                <Download className="w-3.5 h-3.5" />
                دانلود نمونه
              </a>
            </div>
          ))}
        </div>

        {/* Upload Form */}
        <form onSubmit={handleFileUploadSubmit} className="space-y-4">
          <label className="block border-2 border-dashed border-slate-700 hover:border-amber-400/70 rounded-2xl p-6 text-center cursor-pointer transition bg-slate-950/40">
            <Upload className="w-8 h-8 text-amber-400 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-100">
              {selectedFile ? selectedFile.name : 'فایل CSV یا Excel فروش/عملیات خود را اینجا رها کنید یا کلیک کنید'}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              پشتیبانی از فایل‌های نامرتب ایرانی (.csv، .xlsx، .xls) با تاریخ شمسی و اعداد فارسی
            </p>
            <input
              type="file"
              className="hidden"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            />
          </label>

          <div className="flex flex-wrap items-center gap-4">
            <input
              type="text"
              value={customWorkspaceName}
              onChange={(e) => setCustomWorkspaceName(e.target.value)}
              placeholder="نام دلخواه فضای کاری (اختیاری، مثلاً: فروش دی‌ماه فروشگاه من)"
              className="flex-1 min-w-[220px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={applyToCurrent}
                onChange={(e) => setApplyToCurrent(e.target.checked)}
                className="accent-amber-400 w-4 h-4 rounded"
              />
              اعمال روی فضای کاری فعلی
            </label>
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-extrabold text-xs flex items-center gap-2 transition cursor-pointer"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              {uploading ? 'در حال پاک‌سازی و تحلیل...' : 'پاک‌سازی و ورود داده'}
            </button>
          </div>
        </form>

        {/* Data Hygiene Gate Report Card */}
        {hygiene && (
          <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <QualityGauge score={hygiene.data_quality_score} />
              <div className="flex flex-wrap gap-2 text-xs">
                {importResult?.anomalies_detected !== undefined && (
                  <span className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 font-bold tabular-nums">
                    ناهنجاری کشف‌شده: {toFaDigits(importResult.anomalies_detected)} مورد
                  </span>
                )}
                {Array.isArray(importResult?.kpis_created) && importResult.kpis_created.length > 0 && (
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-bold tabular-nums">
                    شاخص ساخته‌شده: {toFaDigits(importResult.kpis_created.length)} KPI
                  </span>
                )}
              </div>
            </div>

            {/* Hygiene Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'کل ردیف‌ها', val: toFaDigits(hygiene.total_rows ?? '—'), accent: 'text-slate-100' },
                { label: 'ردیف معتبر', val: toFaDigits(hygiene.valid_rows ?? '—'), accent: 'text-emerald-300' },
                { label: 'تکراری حذف‌شده', val: toFaDigits(hygiene.duplicate_rows_removed ?? 0), accent: 'text-amber-300' },
                { label: 'سلول خالی اصلاح‌شده', val: toFaDigits(hygiene.missing_cells_fixed ?? 0), accent: 'text-sky-300' },
                { label: 'ارقام فارسی نرمال‌شده', val: toFaDigits(hygiene.persian_digits_normalized ?? 0), accent: 'text-violet-300' },
                {
                  label: 'تبدیل ریال به تومان',
                  val: hygiene.rial_to_toman_converted ? 'انجام شد' : 'نیاز نبود',
                  accent: hygiene.rial_to_toman_converted ? 'text-emerald-300' : 'text-slate-400',
                },
              ].map((stat, i) => (
                <div key={i} className="rounded-xl bg-slate-900 border border-slate-800 p-3 space-y-1">
                  <div className="text-[11px] text-slate-400">{stat.label}</div>
                  <div className={`text-sm font-extrabold tabular-nums ${stat.accent}`}>{stat.val}</div>
                </div>
              ))}
            </div>

            {/* Auto-Mapper Column Mapping */}
            {hygiene.column_mapping && Object.keys(hygiene.column_mapping).length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <ArrowLeftRight className="w-3.5 h-3.5 text-amber-400" />
                  نگاشت هوشمند ستون‌ها (Smart Auto-Mapper)
                </h4>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(hygiene.column_mapping).map(([src, dst]) => (
                    <span
                      key={src}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
                    >
                      <span className="text-slate-400">{src}</span>
                      <span className="mx-1.5 text-amber-400">←</span>
                      <span className="font-bold text-emerald-300" dir="ltr">
                        {String(dst)}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Issues & Outliers List */}
            {Array.isArray(hygiene.issues) && hygiene.issues.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-300">گزارش خطاها و اصلاحات انجام‌شده</h4>
                <div className="space-y-1.5">
                  {hygiene.issues.map((issue, idx) => {
                    const sev = String(issue.severity || 'INFO').toUpperCase()
                    const cls =
                      sev === 'CRITICAL' || sev === 'HIGH' || sev === 'ERROR'
                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                        : sev === 'WARNING' || sev === 'MEDIUM'
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                          : 'bg-sky-500/10 border-sky-500/30 text-sky-200'
                    return (
                      <div key={idx} className={`rounded-lg border px-3 py-2 text-xs flex items-start gap-2 ${cls}`}>
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{typeof issue === 'string' ? issue : issue.message}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* =====================================================================
          SECTION 2: LIVE DEMO CRISIS INJECTION (SIMULATE ANOMALY)
         ===================================================================== */}
      <section className="rounded-2xl bg-gradient-to-l from-rose-950/35 via-slate-900/90 to-slate-900/90 border border-rose-500/35 p-5 lg:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 flex items-center justify-center">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">تزریق بحران تستی زنده (Live Demo Stress Test)</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                مخصوص نمایش زنده جلوی داوران: تزریق شوک ناگهانی به شاخص، کشف فوری Z-Score، کاهش زنده Health Score و ساخت کارت اقدام
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetScenario}
            disabled={resetLoading}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            {resetLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
            بازنشانی سناریوی دمو
          </button>
        </div>

        <div className="grid md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs text-slate-400 mb-1.5">شاخص هدف برای تزریق بحران</label>
            <select
              value={simMetric}
              onChange={(e) => setSimMetric(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-rose-400"
            >
              {metricOptions.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">شدت افت / انحراف ناگهانی</span>
              <span className="font-extrabold text-rose-300 tabular-nums">{toFaDigits(simDropPct)}٪</span>
            </div>
            <input
              type="range"
              min={15}
              max={55}
              step={5}
              value={simDropPct}
              onChange={(e) => setSimDropPct(Number(e.target.value))}
              className="w-full accent-rose-500 cursor-pointer"
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="button"
              onClick={handleSimulateAnomaly}
              disabled={simLoading}
              className="w-full px-4 py-3 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-60 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg shadow-rose-500/25 transition cursor-pointer"
            >
              {simLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <AlertOctagon className="w-4 h-4" />}
              تزریق بحران تستی
            </button>
          </div>
        </div>

        {simResult && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs space-y-1 ${
              simResult.type === 'simulated'
                ? 'bg-rose-500/12 border-rose-500/40 text-rose-100'
                : 'bg-emerald-500/12 border-emerald-500/40 text-emerald-100'
            }`}
          >
            {simResult.type === 'simulated' ? (
              <>
                <div className="font-extrabold flex items-center gap-1.5">
                  <AlertOctagon className="w-4 h-4 text-rose-400" />
                  بحران با موفقیت تزریق شد!
                </div>
                <p className="text-slate-200 leading-5">
                  {simResult.data?.anomaly?.title ||
                    simResult.data?.anomaly?.root_cause_summary ||
                    simResult.data?.anomaly?.summary ||
                    'ناهنجاری جدید روی شاخص انتخابی ثبت شد.'}
                  {simResult.data?.created_action?.title
                    ? ` · اقدام خودکار ساخته‌شده: «${simResult.data.created_action.title}»`
                    : ''}
                  {simResult.data?.health?.score !== undefined
                    ? ` · امتیاز سلامت جدید: ${toFaDigits(simResult.data.health.score)} از ۱۰۰`
                    : ''}
                </p>
              </>
            ) : (
              <div className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                داده‌های دمو با موفقیت به وضعیت پاک اولیه بازنشانی شدند.
              </div>
            )}
          </div>
        )}
      </section>

      {/* =====================================================================
          SECTION 3: SETTINGS & PRIVACY SHIELD (PII MASKING LIVE PREVIEW)
         ===================================================================== */}
      <section className="rounded-2xl bg-slate-900/85 border border-slate-800 p-5 lg:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl border flex items-center justify-center ${
                settingsForm.privacy_masking
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              {settingsForm.privacy_masking ? <ShieldCheck className="w-5 h-5" /> : <Shield className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">تنظیمات موتور تحلیلی و سپر حریم خصوصی (Privacy Shield)</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                ناشناس‌سازی خودکار نام افراد، نام شرکت‌ها و شماره‌های تماس پیش از ارسال به LLM + تنظیم تقویم کاری ایران
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold border ${
              settingsForm.privacy_masking
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            {settingsForm.privacy_masking ? 'سپر حریم خصوصی فعال است' : 'سپر حریم خصوصی غیرفعال'}
          </span>
        </div>

        {/* Settings Controls Grid */}
        <div className="grid md:grid-cols-3 gap-4">
          {/* Toggle 1: Iran Weekend-Aware */}
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-amber-400" />
                  آگاهی از پنجشنبه و جمعه ایران
                </div>
                <p className="text-[11px] text-slate-400 mt-1 leading-5">
                  مقایسه پنجشنبه/جمعه با آخرهفته‌های مشابه و شنبه تا چهارشنبه با روزهای کاری برای جلوگیری از هشدار کاذب
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settingsForm.iran_weekend_aware}
                onClick={() => handleSaveSettings({ iran_weekend_aware: !settingsForm.iran_weekend_aware })}
                className={`w-11 h-6 rounded-full p-0.5 transition shrink-0 cursor-pointer ${
                  settingsForm.iran_weekend_aware ? 'bg-amber-400' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-slate-950 transition-transform ${
                    settingsForm.iran_weekend_aware ? '-translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Toggle 2: Privacy Shield PII Masking */}
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  ناشناس‌سازی خودکار (PII Masking)
                </div>
                <p className="text-[11px] text-slate-400 mt-1 leading-5">
                  جایگزینی خودکار نام مدیران، مشتریان، برندها و شماره‌ها با توکن امن پیش از ارسال به API هوش مصنوعی
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settingsForm.privacy_masking}
                onClick={() => handleSaveSettings({ privacy_masking: !settingsForm.privacy_masking })}
                className={`w-11 h-6 rounded-full p-0.5 transition shrink-0 cursor-pointer ${
                  settingsForm.privacy_masking ? 'bg-emerald-400' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-slate-950 transition-transform ${
                    settingsForm.privacy_masking ? '-translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Slider 3: Anomaly Sensitivity Z-Score */}
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-white flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-sky-400" />
                حساسیت Z-Score
              </span>
              <span className="font-extrabold text-sky-300 tabular-nums" dir="ltr">
                {settingsForm.anomaly_sensitivity.toFixed(1)}σ
              </span>
            </div>
            <input
              type="range"
              min={1.2}
              max={3.0}
              step={0.1}
              value={settingsForm.anomaly_sensitivity}
              onChange={(e) =>
                setSettingsForm((prev) => ({ ...prev, anomaly_sensitivity: Number(e.target.value) }))
              }
              className="w-full accent-sky-400 cursor-pointer"
            />
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-slate-400">حساس‌تر (۱.۲) ← متعادل (۱.۸) → سخت‌گیر (۳.۰)</span>
              <button
                type="button"
                onClick={() => handleSaveSettings()}
                disabled={savingSettings}
                className="px-3 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-[11px] font-bold cursor-pointer"
              >
                {savingSettings ? '...' : 'اعمال'}
              </button>
            </div>
          </div>
        </div>

        {settingsSavedMsg && (
          <div className="text-xs text-emerald-300 flex items-center gap-1.5 font-bold">
            <CheckCircle2 className="w-4 h-4" />
            {settingsSavedMsg}
          </div>
        )}

        {/* Live PII Masking Side-by-Side Preview */}
        <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-4 lg:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Eye className="w-4 h-4 text-emerald-400" />
              پیش‌نمایش زنده داده ناشناس‌شده ارسالی به هوش مصنوعی
            </h3>
            <button
              type="button"
              onClick={loadSettingsAndPreview}
              disabled={loadingPreview}
              className="text-xs text-slate-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingPreview ? 'animate-spin' : ''}`} />
              بروزرسانی پیش‌نمایش
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-2">
              <div className="text-[11px] font-bold text-slate-400">داده خام داخلی (فقط در دیتابیس محلی شما)</div>
              <p className="text-xs leading-6 text-slate-200">
                {privacyPreview?.original_sample ||
                  'گزارش فروشگاه آنلاین کالامارکت: آقای امیر کریمی (۰۹۱۲۳۴۵۶۷۸۹) اعلام کرد درگاه پرداخت دچار خطاست و مشتری آقای رضا محمدی (۰۹۱۹۸۷۶۵۴۳۲) موفق به پرداخت فاکتور ۸۵ میلیون تومانی نشد.'}
              </p>
            </div>

            <div className="rounded-xl bg-emerald-950/25 border border-emerald-500/35 p-4 space-y-2">
              <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                متن ناشناس‌شده ارسالی به مدل AI
              </div>
              <p className="text-xs leading-6 text-emerald-100">
                {settingsForm.privacy_masking
                  ? privacyPreview?.masked_sample ||
                    'گزارش [ORG_1]: [MEMBER_1] ([PHONE_1]) اعلام کرد درگاه پرداخت دچار خطاست و مشتری [PERSON_1] ([PHONE_2]) موفق به پرداخت فاکتور ۸۵ میلیون تومانی نشد.'
                  : privacyPreview?.original_sample || 'سپر حریم خصوصی خاموش است — متن بدون ماسک ارسال می‌شود.'}
              </p>
            </div>
          </div>

          {/* Masked Entities Pills */}
          {settingsForm.privacy_masking && Array.isArray(privacyPreview?.entities_masked) && privacyPreview.entities_masked.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {privacyPreview.entities_masked.map((ent, idx) => (
                <span
                  key={idx}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-slate-900 border border-emerald-500/30 text-slate-200 flex items-center gap-1.5"
                >
                  <span className="text-slate-400">{ent.type}:</span>
                  <span className="line-through text-rose-300/80">{ent.original}</span>
                  <span className="text-emerald-400">←</span>
                  <code className="text-emerald-300 font-bold" dir="ltr">
                    {ent.token}
                  </code>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Collapsible AvalAI Live Connection Tester */}
        <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 space-y-3">
          <button
            type="button"
            onClick={() => setShowAiTest((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Wifi className="w-4 h-4 text-amber-400" />
              تست اتصال زنده AvalAI / بررسی حالت Fallback آفلاین
            </span>
            <span className="text-amber-300">{showAiTest ? 'بستن' : 'باز کردن'}</span>
          </button>

          {showAiTest && (
            <form onSubmit={handleTestAiConnection} className="pt-2 space-y-3 border-t border-slate-800">
              <div className="grid md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Base URL</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={aiTestForm.base_url}
                    onChange={(e) => setAiTestForm({ ...aiTestForm, base_url: e.target.value })}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">مدل</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={aiTestForm.model}
                    onChange={(e) => setAiTestForm({ ...aiTestForm, model: e.target.value })}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">API Key (اختیاری برای تست)</label>
                  <input
                    type="password"
                    dir="ltr"
                    placeholder="aa-..."
                    value={aiTestForm.api_key}
                    onChange={(e) => setAiTestForm({ ...aiTestForm, api_key: e.target.value })}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={aiTesting}
                  className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {aiTesting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  اجرای تست اتصال
                </button>
                {aiTestResult && (
                  <span
                    className={`text-xs font-bold ${aiTestResult.ok ? 'text-emerald-300' : 'text-rose-300'}`}
                  >
                    {aiTestResult.ok
                      ? `متصل شد (${aiTestResult.latency_ms ?? '—'}ms): ${aiTestResult.reply || 'OK'}`
                      : `خطا / Fallback فعال: ${aiTestResult.detail || 'عدم اتصال'}`}
                  </span>
                )}
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  )
}
