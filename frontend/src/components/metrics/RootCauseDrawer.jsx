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

export default function RootCauseDrawer({
  open,
  metric,
  point,
  onClose,
  onConvertToAction,
  onAskAnalyst,
}) {
  const [created, setCreated] = useState(false)

  if (!open || !metric || !point) return null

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
          change_pct: driversBySeg[label]?.delta_percent,
        }))
      : []

  const maxBreakdownVal = Math.max(...breakdown.map((b) => Math.abs(Number(b.value || 0))), 1)
  const zVal = point.z_score ?? metric.z_score
  const baseMean = metric.mean ?? metric.baseline_mean ?? 0
  const changePct =
    baseMean && baseMean !== 0
      ? Number((((point.value - baseMean) / Math.abs(baseMean)) * 100).toFixed(1))
      : metric.change_percent

  async function handleCreate() {
    await onConvertToAction({
      title: `رفع ریشه ناهنجاری «${metric.title}» در تاریخ ${point.jalali}`,
      description: metric.why_short,
      rationale: `انحراف ${formatSignedPercentFa(changePct)} با Z-Score برابر ${zVal} ثبت شده است.`,
      metric_key: metric.key,
      evidence_badge: metric.evidence_badge,
      impact_score: 9,
      urgency_score: 9,
      financial_impact_toman: metric.unit === 'تومان' ? Math.round(Math.abs(point.value - baseMean)) : 15000000,
    })
    setCreated(true)
    setTimeout(() => setCreated(false), 3000)
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={onClose}
      />

      <aside className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-rose-600 dark:text-rose-400">
              <AlertOctagon className="w-4 h-4" />
              پنل تحلیل ریشه (Root-Cause Drawer)
            </span>
            <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
              {metric.title} — {point.jalali}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Core Math Stats */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-rose-500/8 border border-rose-500/25 p-3.5">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">مقدار ثبت‌شده</p>
              <p className="text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                {formatKpiValue(point.value, metric.unit)}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">محدوده نرمال مورد انتظار</p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                {formatKpiValue(point.lower_bound ?? metric.lower_bound, metric.unit)} تا{' '}
                {formatKpiValue(point.upper_bound ?? metric.upper_bound, metric.unit)}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">امتیاز آماری Z-Score</p>
              <p dir="ltr" className="text-lg font-extrabold text-amber-600 dark:text-amber-400 font-mono tabular-nums mt-0.5 text-right">
                {zVal}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">انحراف از میانگین</p>
              <p className="text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                {formatSignedPercentFa(changePct)}
              </p>
            </div>
          </div>

          {/* Deterministic Evidence Badge */}
          <div className="rounded-2xl bg-cyan-500/8 border border-cyan-500/25 p-3.5 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="text-[11px] font-extrabold text-cyan-700 dark:text-cyan-300">
                نشان مدرک قطعی (Evidence Badge)
              </span>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-5">
                {metric.evidence_badge}
              </p>
            </div>
          </div>

          {/* Root Cause Summary */}
          <div className="space-y-1.5">
            <h4 className="text-xs font-extrabold text-slate-900 dark:text-white">
              توضیح علت ریشه‌ای
            </h4>
            <p className="text-xs leading-6 text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/70 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
              {metric.why_short}
            </p>
          </div>

          {/* Channel / Product Breakdown */}
          {breakdown.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-amber-500" />
                تفکیک کانال / زیرشاخص (Driver Breakdown)
              </h4>
              <div className="space-y-2.5">
                {breakdown.map((item, i) => {
                  const pctWidth = Math.max(8, Math.round((Math.abs(Number(item.value || 0)) / maxBreakdownVal) * 100))
                  const isNeg = Number(item.change_pct) < -10
                  return (
                    <div
                      key={i}
                      className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800 dark:text-slate-200">{item.label}</span>
                        <div className="flex items-center gap-2 tabular-nums">
                          <span className="text-slate-500 dark:text-slate-400">
                            {toFaDigits(Number(item.value).toLocaleString())}
                          </span>
                          {item.change_pct !== undefined && (
                            <span
                              className={`font-extrabold ${
                                isNeg ? 'text-rose-500' : 'text-emerald-500'
                              }`}
                            >
                              {formatSignedPercentFa(item.change_pct)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isNeg ? 'bg-rose-500' : 'bg-cyan-500'}`}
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
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2 bg-slate-50/80 dark:bg-slate-950/70">
          <button
            onClick={handleCreate}
            disabled={created}
            className={`w-full py-2.5 px-4 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
              created
                ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                : 'bg-gradient-to-l from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 shadow-md shadow-amber-500/20'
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
                تبدیل این ناهنجاری به اقدام اجرایی
              </>
            )}
          </button>

          <button
            onClick={() => {
              onClose()
              onAskAnalyst(metric)
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Bot className="w-4 h-4 text-amber-500" />
            پرسش عمیق‌تر از تحلیلگر درباره این شاخص
          </button>
        </div>
      </aside>
    </div>
  )
}
