import React, { useState } from 'react'
import {
  AlertOctagon,
  Bot,
  CheckCircle2,
  Layers,
  PlusCircle,
  ShieldCheck,
  X,
} from 'lucide-react'
import {
  formatKpiValue,
  formatSignedPercentFa,
  toFaDigits,
} from '../../utils/format'
import { useModalBehavior } from '../../utils/useModalBehavior'

export default function RootCauseDrawer({
  open,
  metric,
  point,
  onClose,
  onConvertToAction,
  onAskAnalyst,
}) {
  const [created, setCreated] = useState(false)
  useModalBehavior(open, onClose)

  if (!open || !metric || !point) return null

  const latestPt = metric.points?.[metric.points.length - 1]
  const isLatestPoint = !latestPt || point.date === latestPt.date

  const rawBreakdown = point.breakdown
  const driversBySeg = Object.fromEntries(
    (metric.root_cause_drivers || []).map((d) => [d.segment, d])
  )
  const breakdown = Array.isArray(rawBreakdown)
    ? rawBreakdown
    : rawBreakdown && typeof rawBreakdown === 'object'
      ? Object.entries(rawBreakdown).map(([label, value]) => ({
          label,
          value: Number(value || 0),
          change_pct: isLatestPoint ? driversBySeg[label]?.delta_percent : undefined,
        }))
      : []

  const maxBreakdownVal = Math.max(...breakdown.map((b) => Math.abs(Number(b.value || 0))), 1)
  const baseMean = point.baseline ?? metric.mean ?? metric.baseline_mean ?? 0
  const changePct =
    point.change_percent !== undefined && point.change_percent !== null
      ? Number(point.change_percent)
      : baseMean && baseMean !== 0
        ? Number((((point.value - baseMean) / Math.abs(baseMean)) * 100).toFixed(1))
        : Number(metric.change_percent || 0)

  const pointSeverity = point.severity || (isLatestPoint ? metric.status : 'NORMAL')
  const severityMeta = {
    CRITICAL: { label: 'بحرانی', textCls: 'text-red-600', headerCls: 'text-red-600' },
    WARNING: { label: 'نیازمند توجه', textCls: 'text-amber-700', headerCls: 'text-amber-700' },
    POSITIVE: { label: 'رشد مثبت', textCls: 'text-emerald-700', headerCls: 'text-emerald-700' },
    NORMAL: { label: 'عادی', textCls: 'text-slate-900', headerCls: 'text-slate-600' },
  }[pointSeverity] || { label: 'عادی', textCls: 'text-slate-900', headerCls: 'text-slate-600' }

  const pointSummary = isLatestPoint
    ? metric.why_short
    : pointSeverity === 'POSITIVE'
      ? `در تاریخ ${point.jalali}، شاخص «${metric.title}» عملکرد مثبت ${formatSignedPercentFa(changePct)} نسبت به میانگین عادی ثبت کرده است.`
      : pointSeverity === 'CRITICAL' || pointSeverity === 'WARNING'
        ? `در تاریخ ${point.jalali}، انحراف ${formatSignedPercentFa(changePct)} نسبت به میانگین عادی (${formatKpiValue(baseMean, metric.unit)}) ثبت شده است.`
        : `در تاریخ ${point.jalali}، مقدار شاخص «${metric.title}» در محدوده نرمال آماری (${formatSignedPercentFa(changePct)}) قرار داشته است.`

  async function handleCreate() {
    try {
      await onConvertToAction({
        title: `بررسی وضعیت «${metric.title}» در تاریخ ${point.jalali}`,
        description: pointSummary,
        rationale: `انحراف ${formatSignedPercentFa(changePct)} نسبت به میانگین عادی ثبت شده است.`,
        metric_key: metric.key,
        evidence_badge: `منبع: ${metric.title} (${point.jalali}) • انحراف ${formatSignedPercentFa(changePct)}`,
        impact_score: pointSeverity === 'CRITICAL' ? 9 : 7,
        urgency_score: pointSeverity === 'CRITICAL' ? 9 : 7,
        financial_impact_toman: metric.unit === 'تومان' ? Math.round(Math.abs(point.value - baseMean)) : 15000000,
      })
      setCreated(true)
      setTimeout(() => setCreated(false), 3000)
    } catch {
      // toast already displayed by parent
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`تحلیل ریشه ${metric.title}`}
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <aside className="relative z-10 w-full max-w-md bg-white border-s border-slate-200 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${severityMeta.headerCls}`}>
              <AlertOctagon className="w-4 h-4" />
              پنل تحلیل ریشه ({severityMeta.label})
            </span>
            <h3 className="font-semibold text-base text-slate-900">
              {metric.title} — {point.jalali}
            </h3>
          </div>
          <button
            type="button"
            aria-label="بستن پنل تحلیل ریشه"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Core Stats */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] text-slate-500">مقدار ثبت‌شده</p>
              <p className={`text-lg font-semibold tabular-nums mt-0.5 ${severityMeta.textCls}`}>
                {formatKpiValue(point.value, metric.unit)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] text-slate-500">محدوده نرمال مورد انتظار</p>
              <p className="text-sm font-semibold text-slate-900 tabular-nums mt-1">
                {formatKpiValue(point.lower_bound ?? metric.lower_bound, metric.unit)} تا{' '}
                {formatKpiValue(point.upper_bound ?? metric.upper_bound, metric.unit)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] text-slate-500">وضعیت این روز</p>
              <p className={`text-base font-semibold mt-0.5 ${severityMeta.textCls}`}>
                {severityMeta.label}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="text-[11px] text-slate-500">انحراف از میانگین</p>
              <p className={`text-lg font-semibold tabular-nums mt-0.5 ${severityMeta.textCls}`}>
                <bdi dir="ltr">{formatSignedPercentFa(changePct)}</bdi>
              </p>
            </div>
          </div>

          {/* Evidence Summary */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-700">
                مبنای محاسبه ({point.jalali})
              </span>
              <p className="text-xs text-slate-600 leading-5">
                مقایسه با میانگین بازه عادی ({formatKpiValue(baseMean, metric.unit)})
                {point.is_weekend ? ' · الگوی آخرهفته ایران' : ' · الگوی روز کاری ایران'}
              </p>
            </div>
          </div>

          {/* Point-Specific Root Cause Summary */}
          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold text-slate-900">
              توضیح علت تغییر
            </h4>
            <p className="text-xs leading-6 text-slate-700 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              {pointSummary}
            </p>
          </div>

          {/* Channel / Product Breakdown */}
          {breakdown.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-blue-600" />
                تفکیک کانال / زیرشاخص در این تاریخ
              </h4>
              <div className="space-y-2.5">
                {breakdown.map((item, i) => {
                  const pctWidth = Math.max(8, Math.round((Math.abs(Number(item.value || 0)) / maxBreakdownVal) * 100))
                  const isNeg = Number(item.change_pct) < -10
                  return (
                    <div
                      key={i}
                      className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">{item.label}</span>
                        <div className="flex items-center gap-2 tabular-nums">
                          <span className="text-slate-600">
                            {toFaDigits(Number(item.value).toLocaleString())}
                          </span>
                          {item.change_pct !== undefined && (
                            <bdi
                              dir="ltr"
                              className={`font-semibold ${
                                isNeg ? 'text-red-600' : 'text-emerald-700'
                              }`}
                            >
                              {formatSignedPercentFa(item.change_pct)}
                            </bdi>
                          )}
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isNeg ? 'bg-red-600' : 'bg-blue-600'}`}
                          style={{ width: `${pctWidth}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer CTAs */}
        <div className="p-4 border-t border-slate-200 space-y-2 bg-slate-50">
          <button
            type="button"
            onClick={handleCreate}
            disabled={created}
            className={`w-full py-2.5 px-4 rounded-lg font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
              created
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            {created ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                به صف اقدامات اضافه شد!
              </>
            ) : (
              <>
                <PlusCircle className="w-4 h-4" />
                تبدیل به اقدام اجرایی
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onClose()
              onAskAnalyst(metric)
            }}
            className="w-full py-2.5 px-4 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 font-medium text-xs flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Bot className="w-4 h-4 text-blue-600" />
            پرسش عمیق‌تر از تحلیلگر درباره این شاخص
          </button>
        </div>
      </aside>
    </div>
  )
}
