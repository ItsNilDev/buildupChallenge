import React, { useCallback, useEffect, useState } from 'react'
import { api } from '../../api'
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
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  Wifi,
  Zap,
} from 'lucide-react'

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']

function toFaDigits(value) {
  if (value === null || value === undefined) return '—'
  return String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)])
}

const MAX_CLIENT_FILE_BYTES = 15 * 1024 * 1024
const ALLOWED_UPLOAD_EXTS = ['.csv', '.xlsx']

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
  const stroke = safe >= 85 ? '#059669' : safe >= 65 ? '#d97706' : '#dc2626'
  const textCls = safe >= 85 ? 'text-emerald-700' : safe >= 65 ? 'text-amber-700' : 'text-red-700'
  const label = safe >= 85 ? 'عالی و تمیز' : safe >= 65 ? 'نیازمند اصلاح جزئی' : 'داده آشفته (اصلاح خودکار)'

  return (
    <div className="flex items-center gap-4">
      <div className="relative w-24 h-24 shrink-0">
        <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
          <circle cx="48" cy="48" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="8" />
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
          <span className="text-[10px] text-slate-500">از ۱۰۰</span>
        </div>
      </div>
      <div className="space-y-1">
        <div className="text-xs text-slate-500">نمره کیفیت داده (Data Quality)</div>
        <div className={`text-base font-extrabold ${textCls}`}>{label}</div>
        <p className="text-[11px] text-slate-600 leading-5">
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
  const [dragActive, setDragActive] = useState(false)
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
    ai_model: 'gpt-6.1-terra',
  })
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('')
  const [privacyPreview, setPrivacyPreview] = useState(null)
  const [loadingPreview, setLoadingPreview] = useState(false)

  // AvalAI Live Connection Test state
  const [showAiTest, setShowAiTest] = useState(false)
  const [aiTestForm, setAiTestForm] = useState({
    base_url: 'https://api.avalai.ir/v1',
    model: 'gpt-6.1-terra',
    api_key: '',
  })
  const [aiTesting, setAiTesting] = useState(false)
  const [aiTestResult, setAiTestResult] = useState(null)

  const [errorBanner, setErrorBanner] = useState('')
  const [settingsTab, setSettingsTab] = useState('privacy') // 'privacy' | 'import' | 'stress'

  const loadSettingsAndPreview = useCallback(async () => {
    setLoadingPreview(true)
    try {
      const [settingsRes, previewRes, samplesRes] = await Promise.allSettled([
        api.getSettings(workspaceId),
        api.getPrivacyPreview(workspaceId),
        api.getDataSamples(),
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

  function validateAndSelectFile(fileObj) {
    if (!fileObj) return
    const lower = String(fileObj.name || '').toLowerCase()
    if (!ALLOWED_UPLOAD_EXTS.some((ext) => lower.endsWith(ext))) {
      setErrorBanner('فقط فایل‌های با فرمت .csv و .xlsx پشتیبانی می‌شوند.')
      return
    }
    if (fileObj.size > MAX_CLIENT_FILE_BYTES) {
      setErrorBanner('حجم فایل انتخاب‌شده بیش از سقف مجاز ۱۵ مگابایت است.')
      return
    }
    setErrorBanner('')
    setSelectedFile(fileObj)
  }

  async function importFileObject(fileObj) {
    if (!fileObj || uploading) return
    setUploading(true)
    setErrorBanner('')
    try {
      const res = await api.importData(
        fileObj,
        customWorkspaceName.trim() || undefined,
        applyToCurrent && workspaceId ? workspaceId : undefined
      )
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
      const res = await api.simulateAnomaly(payload)
      setSimResult({ type: 'simulated', data: res })
      triggerRefresh(res)
      onNotify?.('بحران تستی تزریق شد و کارت اقدام فوری ساخته شد.')
    } catch (err) {
      setErrorBanner(`خطا در تزریق بحران تستی: ${err.message}`)
    } finally {
      setSimLoading(false)
    }
  }

  async function handleResetScenario() {
    if (resetLoading) return
    if (!window.confirm('آیا از بازنشانی داده‌های این سناریو به حالت اولیه مطمئن هستید؟')) return
    setResetLoading(true)
    setErrorBanner('')
    try {
      const res = await api.resetScenario(workspaceId)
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
    const prevSnapshot = { ...settingsForm }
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
      const updated = await api.updateSettings(payload)
      setSettingsSavedMsg('تنظیمات ذخیره شد و موتور ریاضی به‌روز گردید.')
      setTimeout(() => setSettingsSavedMsg(''), 3000)
      onSettingsChanged?.(updated)
      triggerRefresh(updated)

      const preview = await api.getPrivacyPreview(workspaceId).catch(() => null)
      if (preview) setPrivacyPreview(preview)
    } catch (err) {
      // Rollback optimistic UI state cleanly so Privacy Shield switch never lies!
      setSettingsForm(prevSnapshot)
      setErrorBanner(`خطا در ذخیره تنظیمات: ${err.message}`)
    } finally {
      setSavingSettings(false)
    }
  }

  async function handleTestAiConnection(e, shouldActivate = false) {
    if (e?.preventDefault) e.preventDefault()
    if (aiTesting) return
    setAiTesting(true)
    setAiTestResult(null)
    try {
      const res = shouldActivate
        ? await api.activateAI(aiTestForm)
        : await api.testAI({ ...aiTestForm, activate: false })
      setAiTestResult(res)
      if (res?.ok && shouldActivate) {
        setAiTestForm((prev) => ({ ...prev, api_key: '' }))
        triggerRefresh(res)
        onNotify?.('اتصال زنده AvalAI با موفقیت فعال و در سرور ذخیره شد.')
      }
    } catch (err) {
      setAiTestResult({ ok: false, detail: err.message })
    } finally {
      setAiTesting(false)
    }
  }

  const hygiene = importResult?.hygiene

  return (
    <div className="space-y-5" dir="rtl">
      {/* Clean Settings Tab Switcher — one focused panel at a time (Stripe/Linear Settings pattern) */}
      <div className="inline-flex flex-wrap bg-slate-100 border border-slate-200/80 p-1 rounded-xl gap-1">
        <button
          type="button"
          onClick={() => setSettingsTab('privacy')}
          className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            settingsTab === 'privacy'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.6} />
          حریم خصوصی و اتصال AI
        </button>
        <button
          type="button"
          onClick={() => setSettingsTab('import')}
          className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            settingsTab === 'import'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Database className="w-3.5 h-3.5" strokeWidth={1.6} />
          ورود فایل CSV / Excel
        </button>
        <button
          type="button"
          onClick={() => setSettingsTab('stress')}
          className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            settingsTab === 'stress'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Flame className="w-3.5 h-3.5" strokeWidth={1.6} />
          آزمایش واکنش به بحران
        </button>
      </div>

      {errorBanner && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-3">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner('')}
            className="px-2.5 py-1 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 font-bold cursor-pointer"
          >
            بستن
          </button>
        </div>
      )}

      {/* =====================================================================
          SECTION 1: DATA HYGIENE GATE & CSV/EXCEL IMPORT
         ===================================================================== */}
      {settingsTab === 'import' && <section className="rounded-2xl bg-white border border-slate-200/80 shadow-xs p-5 lg:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <Database className="w-5 h-5 text-slate-500 shrink-0" strokeWidth={1.6} />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                سلامت داده و ورود فایل
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                پاک‌سازی خودکار ارقام فارسی، تبدیل ریال به تومان، حذف ردیف‌های تکراری و نگاشت ستون‌ها
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleQuickDemoDirtyUpload}
            disabled={uploading}
            className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium flex items-center gap-2 transition cursor-pointer"
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 text-slate-500" />}
            تست روی فایل نمونه فارسی
          </button>
        </div>

        {/* Downloadable Sample Files Strip */}
        <div className="grid md:grid-cols-2 gap-3">
          {samples.map((s) => (
            <div
              key={s.filename}
              className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="truncate">{s.title || s.filename}</span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{s.description}</p>
              </div>
              <a
                href={`/api/data/samples/${encodeURIComponent(s.filename)}`}
                download={s.filename}
                className="px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-blue-700 text-xs font-bold flex items-center gap-1.5 shrink-0 transition"
              >
                <Download className="w-3.5 h-3.5" />
                دانلود نمونه
              </a>
            </div>
          ))}
        </div>

        {/* Upload Form with Real Drag-and-Drop + Client-Side Validation */}
        <form onSubmit={handleFileUploadSubmit} className="space-y-4">
          <label
            onDragOver={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setDragActive(true)
            }}
            onDragLeave={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setDragActive(false)
            }}
            onDrop={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setDragActive(false)
              const dropped = e.dataTransfer?.files?.[0]
              if (dropped) validateAndSelectFile(dropped)
            }}
            className={`block border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition ${
              dragActive
                ? 'border-blue-600 bg-blue-50/70'
                : 'border-slate-300 hover:border-blue-500 bg-slate-50/70 hover:bg-blue-50/30'
            }`}
          >
            <Upload className="w-7 h-7 text-blue-600 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-900">
              {selectedFile ? selectedFile.name : 'فایل CSV یا Excel فروش/عملیات خود را اینجا رها کنید یا کلیک کنید'}
            </p>
            <p className="text-xs text-slate-600 mt-1">
              پشتیبانی از فایل‌های نامرتب ایرانی (<bdi dir="ltr">.csv, .xlsx</bdi> · حداکثر ۱۵ مگابایت) با تاریخ شمسی و اعداد فارسی
            </p>
            <input
              type="file"
              className="hidden"
              accept=".csv,.xlsx"
              onChange={(e) => {
                const picked = e.target.files?.[0] || null
                if (picked) validateAndSelectFile(picked)
                e.target.value = ''
              }}
            />
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={customWorkspaceName}
              onChange={(e) => setCustomWorkspaceName(e.target.value)}
              placeholder="نام دلخواه فضای کاری (اختیاری، مثلاً: فروش دی‌ماه فروشگاه من)"
              className="flex-1 min-w-[220px] rounded-xl bg-white border border-slate-300 px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
            />
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={applyToCurrent}
                onChange={(e) => setApplyToCurrent(e.target.checked)}
                className="accent-blue-600 w-4 h-4 rounded"
              />
              اعمال روی فضای کاری فعلی
            </label>
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 transition cursor-pointer"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              {uploading ? 'در حال پاک‌سازی و تحلیل...' : 'پاک‌سازی و ورود داده'}
            </button>
          </div>
        </form>

        {/* Data Hygiene Gate Report Card */}
        {hygiene && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <QualityGauge score={hygiene.data_quality_score} />
              <div className="flex flex-wrap gap-2 text-xs">
                {importResult?.anomalies_detected !== undefined && (
                  <span className="px-3 py-1.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold tabular-nums">
                    ناهنجاری کشف‌شده: {toFaDigits(importResult.anomalies_detected)} مورد
                  </span>
                )}
                {Array.isArray(importResult?.kpis_created) && importResult.kpis_created.length > 0 && (
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold tabular-nums">
                    شاخص ساخته‌شده: {toFaDigits(importResult.kpis_created.length)} KPI
                  </span>
                )}
              </div>
            </div>

            {/* Hygiene Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'کل ردیف‌ها', val: toFaDigits(hygiene.total_rows ?? '—'), accent: 'text-slate-900' },
                { label: 'ردیف معتبر', val: toFaDigits(hygiene.valid_rows ?? '—'), accent: 'text-emerald-700' },
                { label: 'تکراری حذف‌شده', val: toFaDigits(hygiene.duplicate_rows_removed ?? 0), accent: 'text-amber-700' },
                { label: 'سلول خالی اصلاح‌شده', val: toFaDigits(hygiene.missing_cells_fixed ?? 0), accent: 'text-blue-700' },
                { label: 'ارقام فارسی نرمال‌شده', val: toFaDigits(hygiene.persian_digits_normalized ?? 0), accent: 'text-slate-800' },
                {
                  label: 'تبدیل ریال به تومان',
                  val: hygiene.rial_to_toman_converted ? 'انجام شد' : 'نیاز نبود',
                  accent: hygiene.rial_to_toman_converted ? 'text-emerald-700' : 'text-slate-500',
                },
              ].map((stat, i) => (
                <div key={i} className="rounded-xl bg-white border border-slate-200 p-3 space-y-1">
                  <div className="text-[11px] text-slate-500">{stat.label}</div>
                  <div className={`text-sm font-extrabold tabular-nums ${stat.accent}`}>{stat.val}</div>
                </div>
              ))}
            </div>

            {/* Auto-Mapper Column Mapping */}
            {hygiene.column_mapping && Object.keys(hygiene.column_mapping).length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <ArrowLeftRight className="w-3.5 h-3.5 text-blue-600" />
                  نگاشت هوشمند ستون‌ها (<bdi dir="ltr">Smart Auto-Mapper</bdi>)
                </h4>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(hygiene.column_mapping).map(([src, dst]) => (
                    <span
                      key={src}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700"
                    >
                      <span className="text-slate-500">{src}</span>
                      <span className="mx-1.5 text-blue-600">←</span>
                      <bdi dir="ltr" className="font-bold text-emerald-700">
                        {String(dst)}
                      </bdi>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Issues & Outliers List */}
            {Array.isArray(hygiene.issues) && hygiene.issues.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-700">گزارش خطاها و اصلاحات انجام‌شده</h4>
                <div className="space-y-1.5">
                  {hygiene.issues.map((issue, idx) => {
                    const sev = String(issue.severity || 'INFO').toUpperCase()
                    const cls =
                      sev === 'CRITICAL' || sev === 'HIGH' || sev === 'ERROR'
                        ? 'bg-red-50 border-red-200 text-red-800'
                        : sev === 'WARNING' || sev === 'MEDIUM'
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-blue-50 border-blue-200 text-blue-800'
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
      </section>}

      {/* =====================================================================
          SECTION 2: LIVE DEMO CRISIS INJECTION (SIMULATE ANOMALY)
         ===================================================================== */}
      {settingsTab === 'stress' && <section className="rounded-2xl bg-white border border-slate-200/80 shadow-xs p-5 lg:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Flame className="w-5 h-5 text-slate-500 shrink-0" strokeWidth={1.6} />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                آزمایش زنده واکنش به بحران
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                اعمال افت ناگهانی روی شاخص انتخابی برای بررسی کشف سریع هشدار و ساخت خودکار اقدام پیگیری
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetScenario}
            disabled={resetLoading}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            {resetLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
            بازنشانی سناریوی دمو
          </button>
        </div>

        <div className="grid md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">شاخص هدف برای تزریق بحران</label>
            <select
              value={simMetric}
              onChange={(e) => setSimMetric(e.target.value)}
              className="w-full rounded-xl bg-slate-50 border border-slate-300 px-3.5 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-red-500 focus:bg-white"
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
              <span className="text-slate-600 font-medium">شدت افت / انحراف ناگهانی</span>
              <span className="font-extrabold text-red-700 tabular-nums">{toFaDigits(simDropPct)}٪</span>
            </div>
            <input
              type="range"
              min={15}
              max={55}
              step={5}
              value={simDropPct}
              onChange={(e) => setSimDropPct(Number(e.target.value))}
              className="w-full accent-red-600 cursor-pointer"
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="button"
              onClick={handleSimulateAnomaly}
              disabled={simLoading}
              className="w-full px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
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
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            {simResult.type === 'simulated' ? (
              <>
                <div className="font-extrabold flex items-center gap-1.5 text-red-800">
                  <AlertOctagon className="w-4 h-4 text-red-600" />
                  بحران با موفقیت تزریق شد
                </div>
                <p className="text-slate-700 leading-5">
                  {simResult.data?.anomaly?.title ||
                    simResult.data?.anomaly?.root_cause_summary ||
                    simResult.data?.anomaly?.summary ||
                    'ناهنجاری جدید روی شاخص انتخابی ثبت شد.'}
                  {simResult.data?.created_action?.title
                    ? ` · اقدام خودکار ساخته‌شده: «${simResult.data.created_action.title}»`
                    : ''}
                </p>
              </>
            ) : (
              <div className="font-bold flex items-center gap-1.5 text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                داده‌های دمو با موفقیت به وضعیت پاک اولیه بازنشانی شدند.
              </div>
            )}
          </div>
        )}
      </section>}

      {/* =====================================================================
          SECTION 3: SETTINGS & PRIVACY SHIELD (PII MASKING LIVE PREVIEW)
         ===================================================================== */}
      {settingsTab === 'privacy' && <section className="rounded-2xl bg-white border border-slate-200/80 shadow-xs p-5 lg:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {settingsForm.privacy_masking ? (
              <ShieldCheck className="w-5 h-5 text-slate-600 shrink-0" strokeWidth={1.6} />
            ) : (
              <Shield className="w-5 h-5 text-slate-400 shrink-0" strokeWidth={1.6} />
            )}
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                تنظیمات پایش و سپر حریم خصوصی
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ناشناس‌سازی خودکار نام افراد، شرکت‌ها و شماره‌های تماس پیش از ارسال به هوش مصنوعی به همراه تقویم کاری ایران
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <span className={`w-2 h-2 rounded-full ${settingsForm.privacy_masking ? 'bg-emerald-600' : 'bg-amber-600'}`} />
            {settingsForm.privacy_masking ? 'سپر حریم خصوصی فعال' : 'سپر حریم خصوصی غیرفعال'}
          </span>
        </div>

        {/* Settings Controls Grid */}
        <div className="grid md:grid-cols-3 gap-4">
          {/* Toggle 1: Iran Weekend-Aware */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-blue-600" />
                  آگاهی از پنجشنبه و جمعه ایران
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-5">
                  مقایسه پنجشنبه/جمعه با آخرهفته‌های مشابه و شنبه تا چهارشنبه با روزهای کاری برای جلوگیری از هشدار کاذب
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="فعال‌سازی آگاهی از پنجشنبه و جمعه ایران"
                aria-checked={settingsForm.iran_weekend_aware}
                onClick={() => handleSaveSettings({ iran_weekend_aware: !settingsForm.iran_weekend_aware })}
                className={`w-11 h-6 rounded-full p-0.5 transition shrink-0 cursor-pointer ${
                  settingsForm.iran_weekend_aware ? 'bg-blue-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    settingsForm.iran_weekend_aware ? '-translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Toggle 2: Privacy Shield PII Masking */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  ناشناس‌سازی خودکار (<bdi dir="ltr">PII Masking</bdi>)
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-5">
                  جایگزینی خودکار نام مدیران، مشتریان، برندها و شماره‌ها با توکن امن پیش از ارسال به API هوش مصنوعی
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="فعال‌سازی سپر حریم خصوصی و ناشناس‌سازی خودکار"
                aria-checked={settingsForm.privacy_masking}
                onClick={() => handleSaveSettings({ privacy_masking: !settingsForm.privacy_masking })}
                className={`w-11 h-6 rounded-full p-0.5 transition shrink-0 cursor-pointer ${
                  settingsForm.privacy_masking ? 'bg-emerald-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    settingsForm.privacy_masking ? '-translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Slider 3: Alert Detection Sensitivity (plain language, no statistical jargon) */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-slate-500" strokeWidth={1.6} />
                حساسیت تشخیص هشدار
              </span>
              <span className="font-semibold text-slate-700">
                {settingsForm.anomaly_sensitivity <= 1.5
                  ? 'حساس'
                  : settingsForm.anomaly_sensitivity <= 2.2
                    ? 'متعادل'
                    : 'سخت‌گیر'}
              </span>
            </div>
            <input
              type="range"
              dir="ltr"
              aria-label="تنظیم میزان حساسیت تشخیص هشدار"
              min={1.2}
              max={3.0}
              step={0.1}
              value={settingsForm.anomaly_sensitivity}
              onChange={(e) =>
                setSettingsForm((prev) => ({ ...prev, anomaly_sensitivity: Number(e.target.value) }))
              }
              className="w-full exec-slider cursor-pointer"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center justify-between flex-1 text-[11px] text-slate-600" dir="ltr">
                <span>حساس‌تر</span>
                <span>متعادل</span>
                <span>سخت‌گیر</span>
              </div>
              <button
                type="button"
                onClick={() => handleSaveSettings()}
                disabled={savingSettings}
                className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-medium cursor-pointer shrink-0"
              >
                {savingSettings ? '...' : 'اعمال'}
              </button>
            </div>
          </div>
        </div>

        {settingsSavedMsg && (
          <div className="text-xs text-emerald-700 flex items-center gap-1.5 font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {settingsSavedMsg}
          </div>
        )}

        {/* Live PII Masking Side-by-Side Preview */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 lg:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Eye className="w-4 h-4 text-emerald-600" />
              پیش‌نمایش زنده داده ناشناس‌شده ارسالی به هوش مصنوعی
            </h3>
            <button
              type="button"
              onClick={loadSettingsAndPreview}
              disabled={loadingPreview}
              className="text-xs text-slate-600 hover:text-blue-700 font-medium flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingPreview ? 'animate-spin' : ''}`} />
              به‌روزرسانی پیش‌نمایش
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2">
              <div className="text-[11px] font-bold text-slate-500">داده خام داخلی (فقط در دیتابیس محلی شما)</div>
              <p className="text-xs leading-6 text-slate-700">
                {privacyPreview?.original_sample ||
                  'گزارش فروشگاه آنلاین کالامارکت: آقای امیر کریمی (۰۹۱۲۳۴۵۶۷۸۹) اعلام کرد درگاه پرداخت دچار خطاست و مشتری آقای رضا محمدی (۰۹۱۹۸۷۶۵۴۳۲) موفق به پرداخت فاکتور ۸۵ میلیون تومانی نشد.'}
              </p>
            </div>

            <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-4 space-y-2">
              <div className="text-[11px] font-bold text-emerald-700 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                متن ناشناس‌شده ارسالی به مدل AI
              </div>
              <p className="text-xs leading-6 text-emerald-950">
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
                  className="text-[11px] px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-slate-700 flex items-center gap-1.5"
                >
                  <span className="text-slate-500">{ent.type}:</span>
                  <span className="line-through text-red-600/80">{ent.original}</span>
                  <span className="text-emerald-600">←</span>
                  <code className="text-emerald-700 font-bold" dir="ltr">
                    {ent.token}
                  </code>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Collapsible AvalAI Live Connection Tester */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
          <button
            type="button"
            onClick={() => setShowAiTest((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-bold text-slate-800 hover:text-slate-950 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Wifi className="w-4 h-4 text-blue-600" />
              تست اتصال زنده <bdi dir="ltr">AvalAI</bdi> / بررسی حالت <bdi dir="ltr">Fallback</bdi> آفلاین
            </span>
            <span className="text-blue-700">{showAiTest ? 'بستن' : 'باز کردن'}</span>
          </button>

          {showAiTest && (
            <form onSubmit={(e) => handleTestAiConnection(e, false)} className="pt-3 space-y-3 border-t border-slate-200">
              <div className="grid md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">آدرس سرویس (Base URL)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={aiTestForm.base_url}
                    onChange={(e) => setAiTestForm({ ...aiTestForm, base_url: e.target.value })}
                    className="w-full rounded-lg bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">مدل</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={aiTestForm.model}
                    onChange={(e) => setAiTestForm({ ...aiTestForm, model: e.target.value })}
                    className="w-full rounded-lg bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">کلید API (اختیاری برای تست)</label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    dir="ltr"
                    placeholder="aa-..."
                    value={aiTestForm.api_key}
                    onChange={(e) => setAiTestForm({ ...aiTestForm, api_key: e.target.value })}
                    className="w-full rounded-lg bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={aiTesting}
                  className="px-4 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {aiTesting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  فقط تست اتصال
                </button>
                <button
                  type="button"
                  disabled={aiTesting}
                  onClick={() => handleTestAiConnection(null, true)}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {aiTesting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  ذخیره و فعال‌سازی زنده AvalAI
                </button>
                {aiTestResult && (
                  <span
                    className={`text-xs font-bold ${aiTestResult.ok ? 'text-emerald-700' : 'text-red-700'}`}
                  >
                    {aiTestResult.ok
                      ? `متصل شد (${toFaDigits(aiTestResult.latency_ms ?? '—')} میلی‌ثانیه): ${aiTestResult.reply || 'موفق'}`
                      : `خطا / Fallback فعال: ${aiTestResult.detail || 'عدم اتصال'}`}
                  </span>
                )}
              </div>
            </form>
          )}
        </div>
      </section>}
    </div>
  )
}
