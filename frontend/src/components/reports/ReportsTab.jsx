import React, { useCallback, useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  FileDown,
  FileText,
  History,
  Loader2,
  MessageSquareShare,
  Printer,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react'

const PERIOD_OPTIONS = [
  {
    id: 'DAILY',
    label: 'گزارش روزانه',
    desc: 'خلاصه امروز، ناهنجاری‌های فوری و ۳ اقدام اولویت‌دار',
  },
  {
    id: 'WEEKLY',
    label: 'گزارش هفتگی',
    desc: 'روند ۷ روز اخیر، تغییرات شاخص‌ها و جمع‌بندی عملیاتی',
  },
  {
    id: 'BOARD',
    label: 'گزارش هیئت‌مدیره',
    desc: 'نمای کلان مالی، ریسک‌های راهبردی و چشم‌انداز مدیریتی',
  },
]

const STATUS_BADGE = {
  CRITICAL: { label: 'بحرانی', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35 print:bg-rose-50 print:text-rose-800 print:border-rose-300' },
  WARNING: { label: 'هشدار', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35 print:bg-amber-50 print:text-amber-800 print:border-amber-300' },
  POSITIVE: { label: 'رشد مثبت', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 print:bg-emerald-50 print:text-emerald-800 print:border-emerald-300' },
  NORMAL: { label: 'عادی', cls: 'bg-slate-700/60 text-slate-300 border-slate-600 print:bg-slate-100 print:text-slate-700 print:border-slate-300' },
}

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']

function toFaDigits(value) {
  if (value === null || value === undefined) return '—'
  return String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)])
}

function formatToman(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  const num = Number(value)
  if (Math.abs(num) >= 1_000_000_000) {
    return `${toFaDigits((num / 1_000_000_000).toFixed(2))} میلیارد تومان`
  }
  if (Math.abs(num) >= 1_000_000) {
    return `${toFaDigits((num / 1_000_000).toFixed(1))} میلیون تومان`
  }
  return `${toFaDigits(num.toLocaleString('en-US'))} تومان`
}

async function apiRequest(path, options = {}) {
  const res = await fetch(path, options)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.detail || `خطای سرور (${res.status})`)
  }
  return data
}

function buildFallbackMarkdown(report) {
  if (!report) return ''
  const lines = [
    `# ${report.title || 'گزارش مدیریتی نَبضِ مدیر'}`,
    `- **دوره:** ${report.period_label_fa || report.period_type || 'روزانه'}`,
    `- **تاریخ:** ${report.generated_jalali || '—'}`,
    `- **امتیاز سلامت کسب‌وکار:** ${toFaDigits(report.health_score ?? '—')} از ۱۰۰`,
    `- **نمره کیفیت داده:** ${toFaDigits(report.data_quality_score ?? '—')} از ۱۰۰`,
    '',
    '## خلاصه اجرایی',
    report.executive_summary || '—',
  ]
  if (Array.isArray(report.kpi_table) && report.kpi_table.length > 0) {
    lines.push('', '## جدول شاخص‌های کلیدی', '| شاخص | مقدار فعلی | تغییر | وضعیت |', '|---|---:|---:|:---:|')
    for (const row of report.kpi_table) {
      const title = row.title || row.name || row.key || '—'
      const val = row.formatted_value ?? row.value ?? '—'
      const chg = row.change_percent !== undefined ? `${row.change_percent > 0 ? '+' : ''}${row.change_percent}%` : '—'
      const st = STATUS_BADGE[row.status]?.label || row.status || '—'
      lines.push(`| ${title} | ${val} | ${chg} | ${st} |`)
    }
  }
  if (Array.isArray(report.key_events) && report.key_events.length > 0) {
    lines.push('', '## رویدادها و ناهنجاری‌های کلیدی')
    for (const ev of report.key_events) {
      lines.push(`- ${typeof ev === 'string' ? ev : ev.title || ev.description || JSON.stringify(ev)}`)
    }
  }
  if (Array.isArray(report.approved_actions) && report.approved_actions.length > 0) {
    lines.push('', '## اقدامات اولویت‌دار و مصوب')
    for (const act of report.approved_actions) {
      lines.push(`- ${typeof act === 'string' ? act : `${act.title}${act.assignee_name ? ` (مسئول: ${act.assignee_name})` : ''}`}`)
    }
  }
  if (report.outlook) {
    lines.push('', '## چشم‌انداز و توصیه راهبردی', report.outlook)
  }
  return lines.join('\n')
}

function buildFallbackWhatsapp(report) {
  if (!report) return ''
  return [
    `📊 ${report.title || 'گزارش مدیریتی نَبضِ مدیر'} (${report.generated_jalali || ''})`,
    `💚 امتیاز سلامت: ${toFaDigits(report.health_score ?? '—')}/۱۰۰ | کیفیت داده: ${toFaDigits(report.data_quality_score ?? '—')}/۱۰۰`,
    '',
    report.executive_summary || '',
    '',
    report.outlook ? `🎯 چشم‌انداز: ${report.outlook}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export default function ReportsTab({ workspace, workspaceId, workspaceName, onNotify }) {
  const resolvedWorkspaceName = workspaceName || workspace?.name || ''
  const [periodType, setPeriodType] = useState('DAILY')
  const [reports, setReports] = useState([])
  const [activeReport, setActiveReport] = useState(null)
  const [viewMode, setViewMode] = useState('a4') // 'a4' | 'markdown'
  const [loadingList, setLoadingList] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [copiedKey, setCopiedKey] = useState('')
  const [error, setError] = useState('')

  const fetchReports = useCallback(async () => {
    setLoadingList(true)
    setError('')
    try {
      const qs = workspaceId ? `?workspace_id=${encodeURIComponent(workspaceId)}` : ''
      const res = await apiRequest(`/api/reports${qs}`)
      const items = Array.isArray(res) ? res : res.reports || []
      setReports(items)
      if (items.length > 0) {
        setActiveReport((prev) => {
          if (prev && items.some((r) => r.id === prev.id)) return prev
          return items[0]
        })
      } else {
        setActiveReport(null)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingList(false)
    }
  }, [workspaceId])

  useEffect(() => {
    fetchReports()
  }, [fetchReports])

  async function handleGenerateReport() {
    if (generating) return
    setGenerating(true)
    setError('')
    try {
      const payload = { period_type: periodType }
      if (workspaceId) payload.workspace_id = workspaceId
      const created = await apiRequest('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const reportObj = created.report || created
      setActiveReport(reportObj)
      setReports((prev) => [reportObj, ...prev.filter((r) => r.id !== reportObj.id)])
      onNotify?.('گزارش مدیریتی با موفقیت تولید شد.')
    } catch (err) {
      setError(err.message)
    } finally {
      setGenerating(false)
    }
  }

  async function handleSelectReport(report) {
    setActiveReport(report)
    if (!report?.id) return
    try {
      const full = await apiRequest(`/api/reports/${report.id}`)
      setActiveReport(full.report || full)
    } catch {
      // Keep list preview if detail fetch fails
    }
  }

  async function handleCopy(key, text) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(''), 2000)
    } catch {
      setError('کپی در کلیپ‌بورد توسط مرورگر مسدود شد.')
    }
  }

  function handlePrintPdf() {
    setViewMode('a4')
    setTimeout(() => {
      window.print()
    }, 80)
  }

  const healthColor =
    (activeReport?.health_score ?? 0) >= 80
      ? 'text-emerald-300 border-emerald-500/40 bg-emerald-500/15 print:text-emerald-800 print:border-emerald-300 print:bg-emerald-50'
      : (activeReport?.health_score ?? 0) >= 55
        ? 'text-amber-300 border-amber-500/40 bg-amber-500/15 print:text-amber-800 print:border-amber-300 print:bg-amber-50'
        : 'text-rose-300 border-rose-500/40 bg-rose-500/15 print:text-rose-800 print:border-rose-300 print:bg-rose-50'

  const markdownText = activeReport?.markdown || buildFallbackMarkdown(activeReport)
  const whatsappText = activeReport?.whatsapp_summary || buildFallbackWhatsapp(activeReport)

  return (
    <div className="space-y-6" dir="rtl">
      {/* Dedicated A4 Print CSS so printing produces a crisp white executive PDF */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          body {
            background: #ffffff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          body * {
            visibility: hidden !important;
          }
          .nabz-report-print-area,
          .nabz-report-print-area * {
            visibility: visible !important;
          }
          .nabz-report-print-area {
            position: fixed !important;
            inset: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 8mm !important;
            background: #ffffff !important;
            color: #0f172a !important;
            border: none !important;
            box-shadow: none !important;
            border-radius: 0 !important;
          }
          .nabz-no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Header & Generator Controls */}
      <section className="nabz-no-print rounded-2xl bg-slate-900/85 border border-slate-800 p-5 lg:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white">گزارش‌ساز مدیریتی تک‌کلیک</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                تولید گزارش آماده چاپ A4 / PDF، خروجی Markdown و خلاصه بله/واتساپ بر پایه اعداد قطعی موتور ریاضی
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateReport}
            disabled={generating}
            className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow-lg shadow-amber-500/20 transition cursor-pointer"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {generating ? 'در حال نگارش گزارش...' : 'تولید گزارش جدید'}
          </button>
        </div>

        {/* Period Type Selector */}
        <div className="grid md:grid-cols-3 gap-3">
          {PERIOD_OPTIONS.map((opt) => {
            const selected = periodType === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriodType(opt.id)}
                className={`text-right rounded-xl p-4 border transition cursor-pointer ${
                  selected
                    ? 'bg-amber-400/12 border-amber-400/60 shadow-sm shadow-amber-400/10'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-bold text-sm ${selected ? 'text-amber-300' : 'text-slate-100'}`}>
                    {opt.label}
                  </span>
                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                      selected ? 'border-amber-400 bg-amber-400 text-slate-950' : 'border-slate-600'
                    }`}
                  >
                    {selected && <Check className="w-2.5 h-2.5" />}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-5">{opt.desc}</p>
              </button>
            )
          })}
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={fetchReports}
              className="px-3 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 font-bold cursor-pointer"
            >
              تلاش مجدد
            </button>
          </div>
        )}
      </section>

      {/* Main Content Grid: Saved Reports List + A4 Executive Preview */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Saved Reports Sidebar */}
        <aside className="nabz-no-print lg:col-span-4 rounded-2xl bg-slate-900/85 border border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <History className="w-4 h-4 text-amber-400" />
              آرشیو گزارش‌های تولیدشده
            </h3>
            <span className="text-xs text-slate-400 tabular-nums">
              {toFaDigits(reports.length)} گزارش
            </span>
          </div>

          {loadingList ? (
            <div className="py-10 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
              در حال دریافت آرشیو گزارش‌ها...
            </div>
          ) : reports.length === 0 ? (
            <div className="rounded-xl bg-slate-950/60 border border-dashed border-slate-800 p-6 text-center space-y-3">
              <FileDown className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400 leading-6">
                هنوز گزارشی برای این فضای کاری ثبت نشده است. با دکمه بالا اولین گزارش مدیریتی را بسازید.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pl-1">
              {reports.map((rep) => {
                const isActive = activeReport?.id === rep.id
                return (
                  <button
                    key={rep.id || `${rep.period_type}-${rep.created_at}`}
                    type="button"
                    onClick={() => handleSelectReport(rep)}
                    className={`w-full text-right rounded-xl p-3.5 border transition cursor-pointer ${
                      isActive
                        ? 'bg-amber-400/12 border-amber-400/50'
                        : 'bg-slate-950/60 border-slate-800/90 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-amber-300">
                        {rep.period_label_fa || PERIOD_OPTIONS.find((p) => p.id === rep.period_type)?.label || rep.period_type}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {rep.generated_jalali || '—'}
                      </span>
                    </div>
                    <p className="font-bold text-xs text-slate-100 mt-2 line-clamp-2 leading-5">
                      {rep.title || 'گزارش مدیریتی'}
                    </p>
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-400 tabular-nums">
                      <span>سلامت: {toFaDigits(rep.health_score ?? '—')}/۱۰۰</span>
                      <span>•</span>
                      <span>کیفیت داده: {toFaDigits(rep.data_quality_score ?? '—')}/۱۰۰</span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </aside>

        {/* Active Report Viewer (A4 Printable Sheet / Markdown View) */}
        <section className="lg:col-span-8 space-y-4">
          {!activeReport ? (
            <div className="nabz-no-print rounded-2xl bg-slate-900/80 border border-slate-800 p-12 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-400/10 border border-amber-400/30 text-amber-300 flex items-center justify-center mx-auto">
                <Printer className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-extrabold text-white">گزارش آماده چاپ A4 در یک کلیک</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto leading-6">
                  نوع گزارش (روزانه، هفتگی یا هیئت‌مدیره) را انتخاب کنید و روی «تولید گزارش جدید» بزنید تا گزارش ساختاریافته با جدول KPI، ریسک‌ها و اقدامات مصوب آماده چاپ PDF شود.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateReport}
                disabled={generating}
                className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                تولید اولین گزارش
              </button>
            </div>
          ) : (
            <>
              {/* Action Toolbar */}
              <div className="nabz-no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900/85 border border-slate-800 px-4 py-3">
                <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setViewMode('a4')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      viewMode === 'a4' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    نمای چاپ A4
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('markdown')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      viewMode === 'markdown' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    متن Markdown
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy('md', markdownText)}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedKey === 'md' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'md' ? 'کپی شد!' : 'کپی Markdown'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopy('wa', whatsappText)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedKey === 'wa' ? <Check className="w-3.5 h-3.5" /> : <MessageSquareShare className="w-3.5 h-3.5" />}
                    {copiedKey === 'wa' ? 'کپی شد!' : 'کپی برای بله / واتساپ'}
                  </button>

                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    چاپ / ذخیره PDF (A4)
                  </button>
                </div>
              </div>

              {viewMode === 'markdown' ? (
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6 space-y-4">
                  <div className="markdown-body text-sm leading-7 text-slate-200">
                    <ReactMarkdown>{markdownText}</ReactMarkdown>
                  </div>
                  <details className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                    <summary className="text-xs text-slate-400 cursor-pointer font-bold">
                      مشاهده کد خام Markdown
                    </summary>
                    <pre className="mt-3 text-xs text-slate-300 whitespace-pre-wrap leading-6 font-mono">
                      {markdownText}
                    </pre>
                  </details>
                </div>
              ) : (
                /* Clean A4 Executive Report Sheet */
                <article className="nabz-report-print-area rounded-2xl bg-slate-900/95 border border-slate-700/80 p-6 lg:p-8 space-y-6 shadow-xl print:bg-white print:text-slate-900 print:border-0">
                  {/* A4 Top Masthead */}
                  <header className="border-b border-slate-800 print:border-slate-300 pb-5 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-400/15 text-amber-300 border border-amber-400/35 print:bg-amber-100 print:text-amber-900 print:border-amber-300">
                          نَبضِ مدیر · NabzModir AI
                        </span>
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-800 text-slate-200 print:bg-slate-100 print:text-slate-800">
                          {activeReport.period_label_fa || PERIOD_OPTIONS.find((p) => p.id === activeReport.period_type)?.label || 'گزارش مدیریتی'}
                        </span>
                      </div>
                      <h1 className="text-xl lg:text-2xl font-extrabold text-white print:text-slate-950 leading-snug">
                        {activeReport.title || `گزارش مدیریتی ${resolvedWorkspaceName}`}
                      </h1>
                      <p className="text-xs text-slate-400 print:text-slate-600 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        تاریخ صدور: {activeReport.generated_jalali || '۱۰ دی ۱۴۰۵'}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className={`rounded-xl border px-3.5 py-2 text-center ${healthColor}`}>
                        <div className="text-[10px] font-bold opacity-85">امتیاز سلامت</div>
                        <div className="text-xl font-extrabold tabular-nums">
                          {toFaDigits(activeReport.health_score ?? '—')}
                          <span className="text-xs font-normal opacity-75"> / ۱۰۰</span>
                        </div>
                      </div>
                      <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 text-sky-300 print:bg-sky-50 print:text-sky-900 print:border-sky-300 px-3.5 py-2 text-center">
                        <div className="text-[10px] font-bold opacity-85">کیفیت داده</div>
                        <div className="text-xl font-extrabold tabular-nums">
                          {toFaDigits(activeReport.data_quality_score ?? '—')}
                          <span className="text-xs font-normal opacity-75"> / ۱۰۰</span>
                        </div>
                      </div>
                    </div>
                  </header>

                  {/* Executive Summary */}
                  <section className="space-y-2">
                    <h3 className="text-sm font-extrabold text-amber-300 print:text-amber-800 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      خلاصه اجرایی مدیریت
                    </h3>
                    <p className="text-sm leading-7 text-slate-200 print:text-slate-800 bg-slate-950/60 print:bg-slate-50 border border-slate-800 print:border-slate-200 rounded-xl p-4">
                      {activeReport.executive_summary || 'خلاصه اجرایی برای این دوره ثبت نشده است.'}
                    </p>
                  </section>

                  {/* KPI Table */}
                  {Array.isArray(activeReport.kpi_table) && activeReport.kpi_table.length > 0 && (
                    <section className="space-y-2.5">
                      <h3 className="text-sm font-extrabold text-white print:text-slate-900 flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4 text-sky-400 print:text-sky-700" />
                        جدول شاخص‌های کلیدی عملکرد (محاسبه قطعی ریاضی)
                      </h3>
                      <div className="overflow-x-auto rounded-xl border border-slate-800 print:border-slate-300">
                        <table className="w-full text-right text-xs">
                          <thead className="bg-slate-950/80 print:bg-slate-100 text-slate-400 print:text-slate-700 border-b border-slate-800 print:border-slate-300">
                            <tr>
                              <th className="py-2.5 px-3 font-bold">شاخص</th>
                              <th className="py-2.5 px-3 font-bold">مقدار فعلی</th>
                              <th className="py-2.5 px-3 font-bold">انحراف از نرمال</th>
                              <th className="py-2.5 px-3 font-bold">وضعیت</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/80 print:divide-slate-200">
                            {activeReport.kpi_table.map((row, idx) => {
                              const st = STATUS_BADGE[row.status] || STATUS_BADGE.NORMAL
                              const chg = row.change_percent
                              const displayVal = row.formatted_value ?? row.actual ?? row.value ?? row.latest_value
                              const displayChg =
                                chg !== undefined && chg !== null
                                  ? `${chg > 0 ? '+' : ''}${toFaDigits(Number(chg).toFixed(1))}%`
                                  : row.change || '—'
                              return (
                                <tr key={row.key || idx} className="hover:bg-slate-800/30 print:hover:bg-transparent">
                                  <td className="py-2.5 px-3 font-bold text-slate-100 print:text-slate-900">
                                    {row.title || row.name || row.key}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-200 print:text-slate-800 tabular-nums font-medium">
                                    {toFaDigits(displayVal)}
                                  </td>
                                  <td className="py-2.5 px-3 tabular-nums" dir="ltr">
                                    {displayChg}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold border ${st.cls}`}>
                                      {st.label}
                                    </span>
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {/* Two-column Key Events & Approved Actions */}
                  <div className="grid md:grid-cols-2 gap-4">
                    <section className="rounded-xl bg-rose-500/5 print:bg-rose-50/50 border border-rose-500/25 print:border-rose-200 p-4 space-y-2.5">
                      <h3 className="text-sm font-extrabold text-rose-300 print:text-rose-800 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" />
                        رویدادها و ناهنجاری‌های کلیدی
                      </h3>
                      {Array.isArray(activeReport.key_events) && activeReport.key_events.length > 0 ? (
                        <ul className="space-y-2 text-xs leading-6 text-slate-200 print:text-slate-800 list-disc pr-4">
                          {activeReport.key_events.map((ev, i) => (
                            <li key={i}>
                              {typeof ev === 'string' ? (
                                ev
                              ) : (
                                <span>
                                  <strong className="text-white print:text-slate-950">{ev.title}</strong>
                                  {ev.description || ev.detail ? ` — ${ev.description || ev.detail}` : ''}
                                  {ev.evidence_badge || ev.evidence ? (
                                    <span className="block text-[11px] text-slate-400 print:text-slate-600 mt-0.5">
                                      {ev.evidence_badge || ev.evidence}
                                    </span>
                                  ) : null}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-400">ناهنجاری بحرانی جدیدی ثبت نشده است.</p>
                      )}
                    </section>

                    <section className="rounded-xl bg-emerald-500/5 print:bg-emerald-50/50 border border-emerald-500/25 print:border-emerald-200 p-4 space-y-2.5">
                      <h3 className="text-sm font-extrabold text-emerald-300 print:text-emerald-800 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        اقدامات اولویت‌دار و مصوب
                      </h3>
                      {Array.isArray(activeReport.approved_actions) && activeReport.approved_actions.length > 0 ? (
                        <ul className="space-y-2 text-xs leading-6 text-slate-200 print:text-slate-800 list-disc pr-4">
                          {activeReport.approved_actions.map((act, i) => (
                            <li key={i}>
                              {typeof act === 'string' ? (
                                act
                              ) : (
                                <span>
                                  <strong className="text-white print:text-slate-950">{act.title}</strong>
                                  {act.assignee_name || act.assignee ? ` — مسئول: ${act.assignee_name || act.assignee}` : ''}
                                  {act.financial_impact_toman ? (
                                    <span className="block text-[11px] text-emerald-300 print:text-emerald-800 mt-0.5 tabular-nums">
                                      اثر مالی تخمینی: {formatToman(act.financial_impact_toman)}
                                    </span>
                                  ) : act.financial_impact ? (
                                    <span className="block text-[11px] text-emerald-300 print:text-emerald-800 mt-0.5 tabular-nums">
                                      اثر مالی تخمینی: {act.financial_impact}
                                    </span>
                                  ) : null}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-400">اقدام مصوبی در این بازه ثبت نشده است.</p>
                      )}
                    </section>
                  </div>

                  {/* Strategic Outlook */}
                  {activeReport.outlook && (
                    <section className="rounded-xl bg-sky-500/8 print:bg-sky-50 border border-sky-500/25 print:border-sky-200 p-4 space-y-1.5">
                      <h3 className="text-sm font-extrabold text-sky-300 print:text-sky-900">
                        چشم‌انداز و تمرکز دوره بعد
                      </h3>
                      <p className="text-xs leading-6 text-slate-200 print:text-slate-800">
                        {activeReport.outlook}
                      </p>
                    </section>
                  )}

                  {/* Audit & Anti-Hallucination Footer */}
                  <footer className="pt-4 border-t border-slate-800 print:border-slate-300 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 print:text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 print:text-emerald-700" />
                      تمامی شاخص‌ها، درصد تغییرات و Z-Score با موتور ریاضی قطعی Python/Pandas محاسبه شده‌اند (ضدتوهم).
                    </span>
                    <span>NabzModir AI · BuildUp Challenge ۱۴۰۵</span>
                  </footer>
                </article>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
