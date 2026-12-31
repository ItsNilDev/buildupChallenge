import React, { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileBarChart2,
  Flame,
  Loader2,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import { api } from '../../api'
import { copyToClipboard, getStatusMeta, toFaDigits } from '../../utils/format'

/**
 * Fallback Reports view — automatically replaced as soon as Part 3 merges
 * `frontend/src/components/reports/ReportsTab.jsx` (zero merge conflicts).
 */
export function ReportsFallbackView({ workspace, onNotify }) {
  const [periodType, setPeriodType] = useState('DAILY')
  const [report, setReport] = useState(null)
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!workspace?.id) return
    api
      .getReports(workspace.id)
      .then((res) => {
        const list = res.reports || []
        setReports(list)
        if (list.length > 0) setReport(list[0])
      })
      .catch(() => {})
  }, [workspace?.id])

  async function handleGenerate(type = periodType) {
    setLoading(true)
    try {
      const created = await api.createReport({ workspace_id: workspace?.id, period_type: type })
      setReport(created)
      setReports((prev) => [created, ...prev.filter((r) => r.id !== created.id)])
      onNotify?.('گزارش مدیریتی آماده چاپ تولید شد.', 'success')
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  async function handleCopyMarkdown() {
    if (!report?.markdown) return
    await copyToClipboard(report.markdown)
    onNotify?.('متن Markdown گزارش کپی شد.', 'success')
  }

  return (
    <div className="space-y-6">
      <div className="no-print rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileBarChart2 className="w-5 h-5 text-amber-500" />
            گزارش‌ساز مدیریتی تک‌کلیک (آماده چاپ A4 / PDF)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            تولید گزارش رسمی روزانه، هفتگی یا هیئت‌مدیره بر اساس داده‌های قطعی و اقدامات تأییدشده.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'DAILY', label: 'گزارش روزانه' },
            { id: 'WEEKLY', label: 'گزارش هفتگی' },
            { id: 'BOARD', label: 'خلاصه هیئت‌مدیره' },
          ].map((p) => (
            <button
              key={p.id}
              onClick={() => setPeriodType(p.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                periodType === p.id
                  ? 'bg-amber-400 text-slate-950 border-amber-400'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              {p.label}
            </button>
          ))}

          <button
            onClick={() => handleGenerate(periodType)}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            تولید گزارش جدید
          </button>
        </div>
      </div>

      {report ? (
        <div className="print-sheet rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                {report.period_label_fa} • {report.generated_jalali}
              </span>
              <h3 className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                {report.title}
              </h3>
            </div>
            <div className="no-print flex items-center gap-2">
              <button
                onClick={handleCopyMarkdown}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                کپی Markdown
              </button>
              <button
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                چاپ / ذخیره PDF
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500">وضعیت شاخص‌های کلیدی</p>
              <p className="text-2xl font-extrabold text-amber-500 tabular-nums mt-1">
                {toFaDigits(report.health_score)} / ۱۰۰
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500">نمره کیفیت و سلامت داده</p>
              <p className="text-2xl font-extrabold text-emerald-500 tabular-nums mt-1">
                {toFaDigits(report.data_quality_score)} / ۱۰۰
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">خلاصه اجرایی</h4>
            <p className="text-sm leading-7 text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              {report.executive_summary}
            </p>
          </div>

          {report.kpi_table?.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 px-3">شاخص کلیدی</th>
                    <th className="py-2.5 px-3">مقدار فعلی</th>
                    <th className="py-2.5 px-3">تغییر</th>
                    <th className="py-2.5 px-3">Z-Score</th>
                    <th className="py-2.5 px-3">وضعیت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {report.kpi_table.map((row, i) => {
                    const sm = getStatusMeta(row.status)
                    return (
                      <tr key={i}>
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{row.title}</td>
                        <td className="py-2.5 px-3 tabular-nums">{row.value}</td>
                        <td className="py-2.5 px-3 tabular-nums">{row.change}</td>
                        <td className="py-2.5 px-3 tabular-nums" dir="ltr">
                          {row.z_score}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${sm.badge}`}>
                            {sm.label}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {report.outlook && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-4">
              <h4 className="font-bold text-xs text-amber-700 dark:text-amber-300 mb-1">
                اولویت و تمرکز پیشنهادی
              </h4>
              <p className="text-sm text-slate-800 dark:text-slate-200">{report.outlook}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-900/70 border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center space-y-3">
          <FileBarChart2 className="w-10 h-10 text-amber-500/70 mx-auto" />
          <p className="font-bold text-slate-700 dark:text-slate-200">
            هنوز گزارشی برای این سناریو تولید نشده است
          </p>
          <p className="text-xs text-slate-500">
            روی دکمه «تولید گزارش جدید» کلیک کنید تا گزارش مدیریتی آماده PDF ساخته شود.
          </p>
          <button
            onClick={() => handleGenerate('DAILY')}
            className="mt-2 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
          >
            ساخت فوری گزارش روزانه
          </button>
        </div>
      )}

      {reports.length > 1 && (
        <div className="no-print flex flex-wrap gap-2">
          {reports.map((r) => (
            <button
              key={r.id}
              onClick={() => setReport(r)}
              className={`px-3 py-1.5 rounded-xl text-xs border cursor-pointer ${
                report?.id === r.id
                  ? 'bg-amber-400/15 border-amber-400 text-amber-600 dark:text-amber-300 font-bold'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500'
              }`}
            >
              {r.period_label_fa} (#{toFaDigits(r.id)})
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Fallback Data & Privacy view — automatically replaced when Part 3 merges
 * `frontend/src/components/data/DataPrivacyTab.jsx` (zero merge conflicts).
 */
export function DataPrivacyFallbackView({ workspace, onRefresh, onNotify }) {
  const [settings, setSettings] = useState(null)
  const [preview, setPreview] = useState(null)
  const [hygieneResult, setHygieneResult] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [simLoading, setSimLoading] = useState(false)

  async function loadAll() {
    if (!workspace?.id) return
    try {
      const [s, p] = await Promise.all([
        api.getSettings(workspace.id),
        api.getPrivacyPreview(workspace.id),
      ])
      setSettings(s)
      setPreview(p)
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadAll()
  }, [workspace?.id])

  async function handleToggle(field, value) {
    try {
      const updated = await api.updateSettings({ workspace_id: workspace?.id, [field]: value })
      setSettings(updated)
      const p = await api.getPrivacyPreview(workspace?.id)
      setPreview(p)
      onRefresh?.()
      onNotify?.('تنظیمات با موفقیت ذخیره شد.', 'success')
    } catch (err) {
      onNotify?.(err.message, 'error')
    }
  }

  async function handleUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const res = await api.importData(file, workspace?.name, workspace?.id)
      setHygieneResult(res)
      onRefresh?.()
      onNotify?.(`فایل پالایش شد — نمره کیفیت داده: ${toFaDigits(res.hygiene?.data_quality_score || 85)}/۱۰۰`, 'success')
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setUploading(false)
    }
  }

  async function handleSimulateCrisis() {
    setSimLoading(true)
    try {
      await api.simulateAnomaly({ workspace_id: workspace?.id, drop_percent: 32 })
      onRefresh?.()
      onNotify?.('بحران تستی (-۳۲٪) تزریق شد! به مرکز فرماندهی برگردید و تغییر زنده را ببینید.', 'warning')
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setSimLoading(false)
    }
  }

  async function handleReset() {
    await api.resetScenario(workspace?.id)
    onRefresh?.()
    onNotify?.('سناریو به حالت اولیه بازنشانی شد.', 'success')
  }

  return (
    <div className="space-y-6">
      {/* Row 1: Data Hygiene Gate Upload + Simulate Anomaly */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-amber-500" />
                دروازه سلامت داده (Data Hygiene Gate)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                آپلود فایل CSV/Excel فارسی (حتی کثیف با ارقام فارسی، ي/ك و ریال/تومان قاطی)
              </p>
            </div>
            <a
              href="/api/data/samples/sample-sales-dirty-iran.csv"
              className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline shrink-0"
            >
              دانلود نمونه کثیف CSV
            </a>
          </div>

          <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-amber-400 rounded-2xl p-6 text-center cursor-pointer transition">
            {uploading ? (
              <Loader2 className="w-7 h-7 animate-spin text-amber-500 mx-auto mb-2" />
            ) : (
              <Upload className="w-7 h-7 text-amber-500 mx-auto mb-2" />
            )}
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              برای آپلود فایل اکسل یا CSV کلیک کنید
            </p>
            <p className="text-xs text-slate-500 mt-1">
              نگاشت خودکار ستون‌ها + پاک‌سازی ردیف تکراری + محاسبه نمره کیفیت داده
            </p>
            <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleUpload} />
          </label>

          {hygieneResult?.hygiene && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  گزارش پاک‌سازی خودکار
                </span>
                <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-300 tabular-nums">
                  نمره کیفیت: {toFaDigits(hygieneResult.hygiene.data_quality_score)} / ۱۰۰
                </span>
              </div>
              <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-1 list-disc pr-4">
                {(hygieneResult.hygiene.issues || []).map((it, idx) => (
                  <li key={idx}>{it.message}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Demo Crisis Simulator Box */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-rose-500/30 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h3 className="font-extrabold text-base text-rose-600 dark:text-rose-400 flex items-center gap-2">
              <Flame className="w-5 h-5" />
              تزریق بحران تستی (ویژه دمو داوران)
            </h3>
            <p className="text-xs leading-6 text-slate-600 dark:text-slate-400">
              با یک کلیک یک افت ناگهانی ۳۲٪ روی شاخص اصلی تزریق کنید تا موتور ریاضی Z-Score ناهنجاری را کشف کند،
              شاخص‌های کلیدی کاهش یابد و کارت اقدام فوری ساخته شود.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={handleSimulateCrisis}
              disabled={simLoading}
              className="flex-1 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {simLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <AlertTriangle className="w-4 h-4" />}
              تزریق بحران تستی
            </button>
            <button
              onClick={handleReset}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              بازنشانی
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Privacy Shield & Iran Calendar Settings */}
      <div className="rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
        <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-500" />
          سپر حریم خصوصی (PII Masking) و تنظیمات تقویم کاری ایران
        </h3>

        <div className="grid md:grid-cols-2 gap-4">
          <label className="flex items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 cursor-pointer">
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                سپر حریم خصوصی خودکار (PII Masking)
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                جایگزینی نام سازمان، افراد و شماره‌ها با توکن امن قبل از ارسال به LLM
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(settings?.privacy_masking ?? true)}
              onChange={(e) => handleToggle('privacy_masking', e.target.checked)}
              className="w-5 h-5 accent-emerald-500"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 cursor-pointer">
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                آگاهی از پایان هفته ایران (پنجشنبه و جمعه)
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                مقایسه روزهای کاری با روزهای کاری و جلوگیری از هشدار کاذب آخر هفته
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(settings?.iran_weekend_aware ?? true)}
              onChange={(e) => handleToggle('iran_weekend_aware', e.target.checked)}
              className="w-5 h-5 accent-amber-500"
            />
          </label>
        </div>

        {preview && (
          <div className="grid md:grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
              <span className="text-[11px] font-bold text-slate-500">متن خام داخل سازمان:</span>
              <p className="text-xs leading-6 text-slate-700 dark:text-slate-300">
                {preview.original_sample}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/30 p-4 space-y-1.5">
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                داده ناشناس‌شده ارسالی به AI:
              </span>
              <p className="text-xs leading-6 text-slate-800 dark:text-emerald-100">
                {preview.masked_sample}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
