import React from 'react'
import { ArrowDownRight, ArrowUpRight, HelpCircle, LineChart, ShieldCheck } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts'
import { formatSignedPercentFa, getStatusMeta, toFaDigits } from '../../utils/format'

export default function KpiCard({ kpi, onAskWhy, onInspectMetric }) {
  const sm = getStatusMeta(kpi.status)
  const change = Number(kpi.change_percent ?? 0)
  const isUp = change >= 0
  const isGoodChange =
    (kpi.direction === 'UP_IS_GOOD' && change >= 0) ||
    (kpi.direction === 'DOWN_IS_GOOD' && change <= 0)

  const gradId = `spark-${kpi.key}`

  return (
    <div
      className={`rounded-2xl bg-white/95 dark:bg-slate-900/80 border ${sm.ring} p-4 flex flex-col justify-between gap-3 shadow-xs hover:shadow-md dark:hover:border-slate-700 transition group`}
    >
      {/* Top row: Title + Status Badge + Why? Click-to-Ask */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full shrink-0 ${sm.dot}`} />
            <h3 className="text-xs font-bold text-slate-600 dark:text-slate-300 truncate">
              {kpi.title}
            </h3>
          </div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums tracking-tight">
              {toFaDigits(kpi.formatted_value)}
            </span>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${sm.badge}`}>
            {sm.label}
          </span>
          <button
            onClick={() => onAskWhy(kpi)}
            title="پرسش مستقیم از تحلیلگر درباره علت تغییر این شاخص"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/12 hover:bg-amber-400 text-amber-700 dark:text-amber-300 hover:text-slate-950 border border-amber-500/30 text-[11px] font-extrabold transition cursor-pointer"
          >
            <HelpCircle className="w-3 h-3" />
            چرا؟
          </button>
        </div>
      </div>

      {/* Change % + Z-Score + Sparkline */}
      <div className="flex items-end justify-between gap-3">
        <div className="space-y-1">
          <span
            className={`inline-flex items-center gap-0.5 text-xs font-extrabold tabular-nums ${
              isGoodChange
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {isUp ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
            {formatSignedPercentFa(change)}
          </span>
          <div
            dir="ltr"
            className="text-[10px] text-slate-400 dark:text-slate-500 font-mono tabular-nums"
          >
            Z-Score: {kpi.z_score}
          </div>
        </div>

        <div className="h-12 w-32 sm:w-36" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={kpi.sparkline || []} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={sm.stroke} stopOpacity={0.38} />
                  <stop offset="95%" stopColor={sm.stroke} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null
                  const pt = payload[0].payload
                  return (
                    <div
                      dir="rtl"
                      className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-[11px] text-white shadow-lg"
                    >
                      <div className="text-slate-400">{pt.jalali}</div>
                      <div className="font-bold tabular-nums">{toFaDigits(pt.value?.toLocaleString?.() ?? pt.value)}</div>
                    </div>
                  )
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={sm.stroke}
                strokeWidth={2}
                fillOpacity={1}
                fill={`url(#${gradId})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Short Why Explanation */}
      <p className="text-[11px] leading-5 text-slate-600 dark:text-slate-400 line-clamp-2 min-h-[2.5rem]">
        {kpi.why_short}
      </p>

      {/* Evidence Badge + Deep Metrics Link */}
      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <span
          title={kpi.evidence_badge}
          className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 truncate"
        >
          <ShieldCheck className="w-3 h-3 text-cyan-500 shrink-0" />
          <span className="truncate">{kpi.evidence_badge}</span>
        </span>

        <button
          onClick={() => onInspectMetric(kpi.key)}
          className="text-[11px] font-bold text-slate-500 hover:text-amber-500 dark:text-slate-400 dark:hover:text-amber-400 inline-flex items-center gap-1 shrink-0 transition cursor-pointer"
        >
          <LineChart className="w-3 h-3" />
          نمودار
        </button>
      </div>
    </div>
  )
}
