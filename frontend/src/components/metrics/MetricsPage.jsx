import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertOctagon,
  Calendar,
  Flame,
  HelpCircle,
  Loader2,
  MousePointerClick,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  formatKpiValue,
  formatSignedPercentFa,
  getStatusMeta,
  toFaDigits,
} from '../../utils/format'
import RootCauseDrawer from './RootCauseDrawer'

export default function MetricsPage({
  metricsData,
  initialMetricKey,
  onSimulateAnomaly,
  onResetScenario,
  onConvertToAction,
  onAskAnalyst,
  theme,
}) {
  const metrics = metricsData?.metrics || []
  const [selectedKey, setSelectedKey] = useState(initialMetricKey || metrics[0]?.key || '')
  const [drawerPoint, setDrawerPoint] = useState(null)
  const [simLoading, setSimLoading] = useState(false)

  useEffect(() => {
    if (initialMetricKey && metrics.some((m) => m.key === initialMetricKey)) {
      setSelectedKey(initialMetricKey)
    } else if (!metrics.some((m) => m.key === selectedKey) && metrics[0]) {
      setSelectedKey(metrics[0].key)
    }
  }, [initialMetricKey, metrics])

  const activeMetric = useMemo(
    () => metrics.find((m) => m.key === selectedKey) || metrics[0],
    [metrics, selectedKey]
  )

  const chartData = useMemo(() => {
    if (!activeMetric?.points) return []
    return activeMetric.points.map((p) => ({
      ...p,
      bandRange: [p.lower_bound ?? 0, p.upper_bound ?? p.value],
    }))
  }, [activeMetric])

  async function handleSimulate() {
    if (!activeMetric) return
    setSimLoading(true)
    try {
      await onSimulateAnomaly({
        metric_key: activeMetric.key,
        drop_percent: 30,
      })
    } finally {
      setSimLoading(false)
    }
  }

  if (!activeMetric) {
    return (
      <div className="rounded-3xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-10 text-center text-slate-500">
        در حال بارگذاری سری زمانی شاخص‌ها...
      </div>
    )
  }

  const sm = getStatusMeta(activeMetric.status)
  const latestPoint = activeMetric.points?.[activeMetric.points.length - 1]
  const isDark = theme === 'dark'

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            پایش ۳۰ روزه شاخص‌ها و کشف آماری ناهنجاری
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            روی هر <strong className="text-rose-500">نقطه قرمز ناهنجاری</strong> در نمودار کلیک کنید تا پنل تحلیل ریشه (Root-Cause Drawer) باز شود.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {metricsData?.iran_weekend_aware && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-cyan-700 dark:text-cyan-300 text-xs font-bold">
              <Calendar className="w-3.5 h-3.5" />
              پنجشنبه/جمعه تفکیک‌شده (آستانه Z: {toFaDigits(metricsData.anomaly_sensitivity ?? 1.8)})
            </span>
          )}

          <button
            onClick={handleSimulate}
            disabled={simLoading}
            className="px-3.5 py-2 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            {simLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Flame className="w-3.5 h-3.5" />}
            تزریق بحران روی این شاخص
          </button>

          <button
            onClick={onResetScenario}
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            بازنشانی
          </button>
        </div>
      </div>

      {/* KPI Selector Tabs */}
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {metrics.map((m) => {
          const mStatus = getStatusMeta(m.status)
          const active = m.key === activeMetric.key
          return (
            <button
              key={m.key}
              onClick={() => setSelectedKey(m.key)}
              className={`shrink-0 rounded-2xl px-4 py-3 border text-right transition cursor-pointer min-w-[175px] ${
                active
                  ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400 shadow-md'
                  : 'bg-white dark:bg-slate-900/80 border-slate-200 dark:border-slate-800 hover:border-amber-400/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold truncate">{m.title}</span>
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${mStatus.dot}`} />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-extrabold tabular-nums">
                  {toFaDigits(m.formatted_value)}
                </span>
                <span
                  dir="ltr"
                  className={`text-[10px] font-mono ${
                    active ? 'opacity-80' : 'text-slate-400'
                  }`}
                >
                  Z:{m.z_score}
                </span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Main Chart Card */}
      <div className="rounded-3xl bg-white/95 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {activeMetric.title}
              </h3>
              <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${sm.badge}`}>
                {sm.label}
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                انحراف: {formatSignedPercentFa(activeMetric.change_percent)}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl leading-6">
              {activeMetric.why_short}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => latestPoint && setDrawerPoint(latestPoint)}
              className="px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <AlertOctagon className="w-4 h-4" />
              باز کردن تحلیل ریشه (Root-Cause)
            </button>
            <button
              onClick={() => onAskAnalyst(activeMetric)}
              className="px-3.5 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
              چرا این تغییر رخ داد؟
            </button>
          </div>
        </div>

        {/* Stat Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3">
            <span className="text-[11px] text-slate-500">مقدار روز آخر</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {toFaDigits(activeMetric.formatted_value)}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3">
            <span className="text-[11px] text-slate-500">میانگین پایه (μ)</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {activeMetric.formatted_baseline
                ? toFaDigits(activeMetric.formatted_baseline)
                : formatKpiValue(activeMetric.mean ?? activeMetric.baseline_mean, activeMetric.unit)}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3">
            <span className="text-[11px] text-slate-500">باند نرمال آماری</span>
            <p className="text-xs sm:text-sm font-extrabold text-cyan-600 dark:text-cyan-400 tabular-nums mt-1">
              {formatKpiValue(activeMetric.lower_bound, activeMetric.unit)} —{' '}
              {formatKpiValue(activeMetric.upper_bound, activeMetric.unit)}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3">
            <span className="text-[11px] text-slate-500">امتیاز Z-Score</span>
            <p dir="ltr" className="text-base font-extrabold text-amber-600 dark:text-amber-400 font-mono tabular-nums mt-0.5 text-right">
              {activeMetric.z_score}
            </p>
          </div>
        </div>

        {/* 30-Day Recharts ComposedChart with Normal Band & Clickable Anomaly Dots */}
        <div className="h-80 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 16, right: 16, left: 6, bottom: 8 }}
              onClick={(state) => {
                const payload = state?.activePayload?.[0]?.payload
                if (payload) setDrawerPoint(payload)
              }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isDark ? '#1e293b' : '#e2e8f0'}
              />
              <XAxis
                dataKey="jalali"
                stroke={isDark ? '#94a3b8' : '#64748b'}
                fontSize={11}
                interval={3}
              />
              <YAxis
                stroke={isDark ? '#94a3b8' : '#64748b'}
                fontSize={11}
                tickFormatter={(v) =>
                  activeMetric.unit === 'تومان' && Math.abs(v) >= 1_000_000
                    ? `${toFaDigits((v / 1_000_000).toFixed(0))}M`
                    : toFaDigits(v)
                }
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null
                  const pt = payload[0].payload
                  return (
                    <div
                      dir="rtl"
                      className="rounded-2xl bg-slate-900/95 border border-slate-700 p-3 text-xs text-white shadow-xl space-y-1 min-w-[190px]"
                    >
                      <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-800">
                        <span className="font-bold text-amber-300">{pt.jalali}</span>
                        {pt.is_weekend && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">
                            آخر هفته ایران
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">مقدار واقعی:</span>
                        <span className="font-extrabold tabular-nums">
                          {formatKpiValue(pt.value, activeMetric.unit)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">باند نرمال:</span>
                        <span className="text-cyan-300 tabular-nums">
                          {formatKpiValue(pt.lower_bound, activeMetric.unit)} تا{' '}
                          {formatKpiValue(pt.upper_bound, activeMetric.unit)}
                        </span>
                      </div>
                      {pt.is_anomaly && (
                        <div className="pt-1 text-rose-400 font-bold flex items-center gap-1">
                          <AlertOctagon className="w-3.5 h-3.5" />
                          ناهنجاری شناسایی شد (کلیک برای تحلیل ریشه)
                        </div>
                      )}
                    </div>
                  )
                }}
              />
              {/* Normal confidence band */}
              <Area
                type="monotone"
                dataKey="bandRange"
                name="باند نرمال"
                stroke="none"
                fill={isDark ? '#06b6d4' : '#0891b2'}
                fillOpacity={isDark ? 0.14 : 0.12}
                isAnimationActive={false}
              />
              {/* Actual value line with interactive anomaly dots */}
              <Line
                type="monotone"
                dataKey="value"
                name={activeMetric.title}
                stroke="#f59e0b"
                strokeWidth={2.7}
                activeDot={{ r: 7, fill: '#f59e0b', stroke: '#fff', strokeWidth: 2, cursor: 'pointer' }}
                dot={(props) => {
                  const { cx, cy, payload } = props
                  if (cx == null || cy == null) return null
                  if (payload?.is_anomaly) {
                    return (
                      <g
                        key={`anom-${payload.date}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          setDrawerPoint(payload)
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <circle cx={cx} cy={cy} r={11} fill="rgba(244, 63, 94, 0.25)" />
                        <circle cx={cx} cy={cy} r={6} fill="#f43f5e" stroke="#ffffff" strokeWidth={2} />
                      </g>
                    )
                  }
                  if (payload?.is_weekend) {
                    return (
                      <circle
                        key={`wk-${payload.date}`}
                        cx={cx}
                        cy={cy}
                        r={3}
                        fill="#06b6d4"
                        fillOpacity={0.65}
                      />
                    )
                  }
                  return null
                }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Legend + Evidence Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-rose-500 ring-4 ring-rose-500/20" />
              نقطه ناهنجاری (قابل کلیک)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-2.5 rounded bg-cyan-500/25 border border-cyan-500/40" />
              باند نرمال آماری
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
              آخر هفته ایران (پنجشنبه/جمعه)
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            {activeMetric.evidence_badge}
          </span>
        </div>
      </div>

      {/* Detected Anomalies List */}
      <div className="rounded-3xl bg-white/95 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/90 p-5 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-rose-500" />
            ناهنجاری‌های ثبت‌شده در این شاخص ({toFaDigits(activeMetric.anomalies?.length || 0)} مورد)
          </h3>
          <span className="text-[11px] text-slate-500 flex items-center gap-1">
            <MousePointerClick className="w-3.5 h-3.5" />
            برای بررسی ریشه کلیک کنید
          </span>
        </div>

        {activeMetric.anomalies?.length > 0 ? (
          <div className="grid md:grid-cols-2 gap-3">
            {activeMetric.anomalies.map((an) => {
              const matchingPt =
                activeMetric.points.find((p) => p.date === an.date) || latestPoint
              return (
                <button
                  key={an.id}
                  onClick={() => setDrawerPoint(matchingPt)}
                  className="text-right rounded-2xl bg-rose-500/6 hover:bg-rose-500/12 border border-rose-500/25 p-4 flex items-center justify-between gap-3 transition cursor-pointer"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        تاریخ {an.jalali}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300 tabular-nums">
                        {formatSignedPercentFa(an.change_percent)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      مقدار: <strong>{toFaDigits(an.formatted_value ?? an.formatted_actual)}</strong> | Z-Score:{' '}
                      <span dir="ltr" className="font-mono">
                        {an.z_score}
                      </span>
                    </p>
                  </div>
                  <span className="text-xs font-bold text-rose-600 dark:text-rose-300 shrink-0">
                    تحلیل ریشه ←
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500 py-4 text-center">
            در ۳۰ روز اخیر هیچ ناهنجاری خارج از باند نرمال برای این شاخص ثبت نشده است.
          </p>
        )}
      </div>

      {/* Root-Cause Drawer */}
      <RootCauseDrawer
        open={Boolean(drawerPoint)}
        metric={activeMetric}
        point={drawerPoint}
        onClose={() => setDrawerPoint(null)}
        onConvertToAction={onConvertToAction}
        onAskAnalyst={onAskAnalyst}
      />
    </div>
  )
}
