import React, { useCallback, useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { api } from '../../api'
import { copyToClipboard, toFaDigits as fmtFaDigits } from '../../utils/format'
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  FileDown,
  FilePlus2,
  FileText,
  History,
  Loader2,
  Printer,
  ShieldCheck,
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
  CRITICAL: { label: 'بحرانی', cls: 'bg-red-50 text-red-700 border-red-200' },
  WARNING: { label: 'هشدار', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  POSITIVE: { label: 'رشد مثبت', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  NORMAL: { label: 'عادی', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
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

const SAFE_MD_COMPONENTS = {
  img: () => null,
  a: ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
}

function MarkdownWithTables({ content }) {
  const lines = String(content || '').split('\n')
  const blocks = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const next = lines[i + 1] || ''
    if (
      line.trim().startsWith('|') &&
      line.trim().endsWith('|') &&
      /^\|[\s:|-]+\|$/.test(next.trim())
    ) {
      const parseRow = (r) =>
        r
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim())
      const headers = parseRow(line)
      i += 2
      const rows = []
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        rows.push(parseRow(lines[i]))
        i += 1
      }
      blocks.push({ type: 'table', headers, rows })
    } else {
      const textLines = []
      while (
        i < lines.length &&
        !(
          lines[i].trim().startsWith('|') &&
          lines[i].trim().endsWith('|') &&
          /^\|[\s:|-]+\|$/.test((lines[i + 1] || '').trim())
        )
      ) {
        textLines.push(lines[i])
        i += 1
      }
      blocks.push({ type: 'md', text: textLines.join('\n') })
    }
  }

  return (
    <div className="markdown-body text-sm leading-7 text-slate-800 space-y-2">
      {blocks.map((blk, idx) =>
        blk.type === 'table' ? (
          <div key={idx} className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  {blk.headers.map((h, hi) => (
                    <th key={hi}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {blk.rows.map((r, ri) => (
                  <tr key={ri}>
                    {r.map((cell, ci) => (
                      <td key={ci}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ReactMarkdown key={idx} components={SAFE_MD_COMPONENTS}>
            {blk.text}
          </ReactMarkdown>
        )
      )}
    </div>
  )
}

function buildFallbackMarkdown(report) {
  if (!report) return ''
  const lines = [
    `# ${report.title || 'گزارش مدیریتی مدیریار'}`,
    `- **دوره:** ${report.period_label_fa || report.period_type || 'روزانه'}`,
    `- **تاریخ:** ${report.generated_jalali || '—'}`,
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
      const chg =
        row.change_percent !== undefined
          ? `${row.change_percent > 0 ? '+' : row.change_percent < 0 ? '−' : ''}${fmtFaDigits(Math.abs(row.change_percent))}٪`
          : '—'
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
    `${report.title || 'گزارش مدیریتی مدیر‌یار'} (${report.generated_jalali || ''})`,
    `کیفیت داده: ${toFaDigits(report.data_quality_score ?? '—')}/۱۰۰`,
    '',
    report.executive_summary || '',
    '',
    report.outlook ? `چشم‌انداز: ${report.outlook}` : '',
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
  const listSeqRef = useRef(0)
  const detailSeqRef = useRef(0)

  const fetchReports = useCallback(async () => {
    const seq = ++listSeqRef.current
    setLoadingList(true)
    setError('')
    try {
      const res = await api.getReports(workspaceId)
      if (seq !== listSeqRef.current) return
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
      if (seq === listSeqRef.current) setError(err.message)
    } finally {
      if (seq === listSeqRef.current) setLoadingList(false)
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
      const created = await api.createReport(payload)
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
    const seq = ++detailSeqRef.current
    try {
      const full = await api.getReportById(report.id, workspaceId)
      if (seq === detailSeqRef.current) {
        setActiveReport(full.report || full)
      }
    } catch {
      // Keep list preview if detail fetch fails
    }
  }

  async function handleCopy(key, text) {
    const ok = await copyToClipboard(text)
    if (ok) {
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(''), 2000)
    } else {
      setError('کپی در کلیپ‌بورد توسط مرورگر مسدود شد.')
    }
  }

  function handlePrintPdf() {
    setViewMode('a4')
    setTimeout(() => {
      window.print()
    }, 80)
  }

  const markdownText = activeReport?.markdown || buildFallbackMarkdown(activeReport)
  const whatsappText = activeReport?.whatsapp_summary || buildFallbackWhatsapp(activeReport)

  return (
    <div className="space-y-5" dir="rtl">
      {/* Header & Generator Controls */}
      <section className="modiryar-no-print rounded-2xl bg-white border border-slate-200/80 shadow-xs p-5 lg:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <FileText className="w-5 h-5 text-slate-500 shrink-0" strokeWidth={1.6} />
            <div>
              <h2 className="text-base font-semibold text-slate-900">گزارش‌ساز مدیریتی تک‌کلیک</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                تولید گزارش آماده چاپ <bdi dir="ltr">A4 / PDF</bdi> و خروجی متنی بر پایه اعداد واقعی سامانه
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateReport}
            disabled={generating}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-medium text-xs flex items-center gap-2 transition cursor-pointer"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FilePlus2 className="w-4 h-4" />}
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
                className={`text-start rounded-xl p-4 border transition cursor-pointer ${
                  selected
                    ? 'bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/20'
                    : 'bg-slate-50/70 border-slate-200 hover:border-slate-300 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-bold text-sm ${selected ? 'text-blue-700' : 'text-slate-900'}`}>
                    {opt.label}
                  </span>
                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      selected ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white'
                    }`}
                  >
                    {selected && <Check className="w-2.5 h-2.5" />}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1.5 leading-5">{opt.desc}</p>
              </button>
            )
          })}
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={fetchReports}
              className="px-3 py-1 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 font-bold cursor-pointer"
            >
              تلاش مجدد
            </button>
          </div>
        )}
      </section>

      {/* Main Content Grid: Saved Reports List + A4 Executive Preview */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Saved Reports Sidebar */}
        <aside className="modiryar-no-print lg:col-span-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs p-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-blue-600" />
              آرشیو گزارش‌های تولیدشده
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {toFaDigits(reports.length)} گزارش
            </span>
          </div>

          {loadingList ? (
            <div className="py-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              در حال دریافت آرشیو گزارش‌ها...
            </div>
          ) : reports.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-6 text-center space-y-3">
              <FileDown className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-600 leading-6">
                هنوز گزارشی برای این فضای کاری ثبت نشده است. با دکمه بالا اولین گزارش مدیریتی را بسازید.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pe-1">
              {reports.map((rep) => {
                const isActive = activeReport?.id === rep.id
                return (
                  <button
                    key={rep.id || `${rep.period_type}-${rep.created_at}`}
                    type="button"
                    onClick={() => handleSelectReport(rep)}
                    className={`w-full text-start rounded-xl p-3.5 border transition cursor-pointer ${
                      isActive
                        ? 'bg-blue-50/70 border-blue-400'
                        : 'bg-slate-50/60 border-slate-200 hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          isActive ? 'bg-blue-600 text-white' : 'bg-slate-200/80 text-slate-700'
                        }`}
                      >
                        {rep.period_label_fa || PERIOD_OPTIONS.find((p) => p.id === rep.period_type)?.label || rep.period_type}
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {rep.generated_jalali || '—'}
                      </span>
                    </div>
                    <p className="font-bold text-xs text-slate-900 mt-2 line-clamp-2 leading-5">
                      {rep.title || 'گزارش مدیریتی'}
                    </p>
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-500 tabular-nums">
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
            <div className="modiryar-no-print rounded-2xl bg-white border border-slate-200/80 shadow-xs p-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto">
                <Printer className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-extrabold text-slate-900">گزارش آماده چاپ A4 در یک کلیک</h3>
                <p className="text-xs text-slate-600 max-w-md mx-auto leading-6">
                  نوع گزارش (روزانه، هفتگی یا هیئت‌مدیره) را انتخاب کنید و روی «تولید گزارش جدید» بزنید تا گزارش ساختاریافته با جدول KPI، ریسک‌ها و اقدامات مصوب آماده چاپ PDF شود.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateReport}
                disabled={generating}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-2 transition cursor-pointer"
              >
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FilePlus2 className="w-4 h-4" />}
                تولید اولین گزارش
              </button>
            </div>
          ) : (
            <>
              {/* Action Toolbar */}
              <div className="modiryar-no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200/80 shadow-xs px-4 py-3">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setViewMode('a4')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      viewMode === 'a4'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    نمای چاپ A4
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('markdown')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      viewMode === 'markdown'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    متن Markdown
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy('txt', viewMode === 'markdown' ? markdownText : whatsappText)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedKey === 'txt' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'txt' ? 'کپی شد' : 'کپی متن گزارش'}
                  </button>

                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    چاپ / ذخیره PDF (A4)
                  </button>
                </div>
              </div>

              {viewMode === 'markdown' ? (
                <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs p-6 space-y-4">
                  <MarkdownWithTables content={markdownText} />
                  <details className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <summary className="text-xs text-slate-700 cursor-pointer font-bold">
                      مشاهده کد خام Markdown
                    </summary>
                    <pre className="mt-3 text-xs text-slate-700 whitespace-pre-wrap leading-6 font-mono bg-white border border-slate-200 rounded-lg p-3">
                      {markdownText}
                    </pre>
                  </details>
                </div>
              ) : (
                /* Crisp White A4 Executive Report Sheet */
                <article className="modiryar-report-print-area rounded-2xl bg-white border border-slate-200/90 shadow-xs p-6 lg:p-8 space-y-6">
                  {/* A4 Top Masthead */}
                  <header className="border-b border-slate-200 pb-5 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          مدیریار · <bdi dir="ltr">ModirYar AI</bdi>
                        </span>
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {activeReport.period_label_fa || PERIOD_OPTIONS.find((p) => p.id === activeReport.period_type)?.label || 'گزارش مدیریتی'}
                        </span>
                      </div>
                      <h1 className="text-xl lg:text-2xl font-extrabold text-slate-900 leading-snug">
                        {activeReport.title || `گزارش مدیریتی ${resolvedWorkspaceName}`}
                      </h1>
                      <p className="text-xs text-slate-500 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        تاریخ صدور: {activeReport.generated_jalali || '۱۰ دی ۱۴۰۵'}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="rounded-xl border border-blue-200 bg-blue-50/70 text-blue-800 px-3.5 py-2 text-center">
                        <div className="text-[10px] font-bold text-blue-600">کیفیت داده</div>
                        <div className="text-xl font-extrabold tabular-nums">
                          {toFaDigits(activeReport.data_quality_score ?? '—')}
                          <span className="text-xs font-medium text-blue-600/80"> / ۱۰۰</span>
                        </div>
                      </div>
                    </div>
                  </header>

                  {/* Executive Summary */}
                  <section className="space-y-2">
                    <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-blue-600" />
                      خلاصه اجرایی مدیریت
                    </h3>
                    <p className="text-sm leading-7 text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-4">
                      {activeReport.executive_summary || 'خلاصه اجرایی برای این دوره ثبت نشده است.'}
                    </p>
                  </section>

                  {/* KPI Table */}
                  {Array.isArray(activeReport.kpi_table) && activeReport.kpi_table.length > 0 && (
                    <section className="space-y-2.5">
                      <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4 text-blue-600" />
                        جدول شاخص‌های کلیدی عملکرد (محاسبه قطعی ریاضی)
                      </h3>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-start text-xs">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3 font-bold text-start">شاخص</th>
                              <th className="py-2.5 px-3 font-bold text-start">مقدار فعلی</th>
                              <th className="py-2.5 px-3 font-bold text-start">انحراف از نرمال</th>
                              <th className="py-2.5 px-3 font-bold text-start">وضعیت</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/80">
                            {activeReport.kpi_table.map((row, idx) => {
                              const st = STATUS_BADGE[row.status] || STATUS_BADGE.NORMAL
                              const chg = row.change_percent
                              const displayVal = row.formatted_value ?? row.actual ?? row.value ?? row.latest_value
                              const displayChg =
                                chg !== undefined && chg !== null
                                  ? `${chg > 0 ? '+' : ''}${toFaDigits(Number(chg).toFixed(1))}%`
                                  : row.change || '—'
                              return (
                                <tr key={row.key || idx} className="hover:bg-slate-50/80">
                                  <td className="py-2.5 px-3 font-bold text-slate-900">
                                    {row.title || row.name || row.key}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-700 tabular-nums font-medium">
                                    {toFaDigits(displayVal)}
                                  </td>
                                  <td className="py-2.5 px-3 tabular-nums text-slate-700">
                                    <bdi dir="ltr">{displayChg}</bdi>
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

                  {/* Two-column Key Events & Approved Actions — calm neutral surfaces with semantic dots */}
                  <div className="grid md:grid-cols-2 gap-4">
                    <section className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                      <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />
                        رویدادها و ناهنجاری‌های کلیدی
                      </h3>
                      {Array.isArray(activeReport.key_events) && activeReport.key_events.length > 0 ? (
                        <ul className="space-y-2 text-xs leading-6 text-slate-700 list-disc ps-4">
                          {activeReport.key_events.map((ev, i) => (
                            <li key={i}>
                              {typeof ev === 'string' ? (
                                ev
                              ) : (
                                <span>
                                  <strong className="text-slate-900">{ev.title}</strong>
                                  {ev.description || ev.detail ? ` — ${ev.description || ev.detail}` : ''}
                                  {ev.evidence_badge || ev.evidence ? (
                                    <span className="block text-[11px] text-slate-500 mt-0.5">
                                      {String(ev.evidence_badge || ev.evidence).replace(/\s*•\s*Z-Score:[^•]*/gi, '')}
                                    </span>
                                  ) : null}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-600">ناهنجاری بحرانی جدیدی ثبت نشده است.</p>
                      )}
                    </section>

                    <section className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                      <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                        اقدامات اولویت‌دار و مصوب
                      </h3>
                      {Array.isArray(activeReport.approved_actions) && activeReport.approved_actions.length > 0 ? (
                        <ul className="space-y-2 text-xs leading-6 text-slate-700 list-disc ps-4">
                          {activeReport.approved_actions.map((act, i) => (
                            <li key={i}>
                              {typeof act === 'string' ? (
                                act
                              ) : (
                                <span>
                                  <strong className="text-slate-900">{act.title}</strong>
                                  {act.assignee_name || act.assignee ? ` — مسئول: ${act.assignee_name || act.assignee}` : ''}
                                  {act.financial_impact_toman ? (
                                    <span className="block text-[11px] text-emerald-700 font-medium mt-0.5 tabular-nums">
                                      اثر مالی تخمینی: {formatToman(act.financial_impact_toman)}
                                    </span>
                                  ) : act.financial_impact ? (
                                    <span className="block text-[11px] text-emerald-700 font-medium mt-0.5 tabular-nums">
                                      اثر مالی تخمینی: {act.financial_impact}
                                    </span>
                                  ) : null}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-600">اقدام مصوبی در این بازه ثبت نشده است.</p>
                      )}
                    </section>
                  </div>

                  {/* Strategic Outlook */}
                  {activeReport.outlook && (
                    <section className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
                      <h3 className="text-sm font-semibold text-slate-900">
                        چشم‌انداز و تمرکز دوره بعد
                      </h3>
                      <p className="text-xs leading-6 text-slate-700">
                        {activeReport.outlook}
                      </p>
                    </section>
                  )}

                  {/* Audit Footer */}
                  <footer className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
                      تمامی شاخص‌ها و درصد تغییرات بر پایه محاسبات قطعی سامانه مدیر‌یار استخراج شده‌اند.
                    </span>
                    <span className="font-medium text-slate-600">
                      <bdi dir="ltr">ModirYar AI</bdi> · ۱۴۰۵
                    </span>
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
