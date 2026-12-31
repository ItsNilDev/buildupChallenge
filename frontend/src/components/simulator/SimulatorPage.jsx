import React, { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PlusCircle,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatToman, toFaDigits } from '../../utils/format'

const PRESETS = [
  {
    id: 'fx_shock',
    label: 'شوک ارزی (+۲۰٪ هزینه)',
    params: { cost_shock_pct: 20, discount_pct: 0, ad_budget_change_pct: 0, conversion_boost_pct: 0, receivables_recovery_pct: 0 },
  },
  {
    id: 'discount_campaign',
    label: 'کمپین تخفیف ۱۵٪',
    params: { cost_shock_pct: 0, discount_pct: 15, ad_budget_change_pct: 25, conversion_boost_pct: 5, receivables_recovery_pct: 0 },
  },
  {
    id: 'fix_checkout',
    label: 'رفع خطای درگاه (+۲۰٪ تبدیل)',
    params: { cost_shock_pct: 0, discount_pct: 0, ad_budget_change_pct: 10, conversion_boost_pct: 20, receivables_recovery_pct: 30 },
  },
  {
    id: 'cash_rescue',
    label: 'نجات نقدینگی (وصول ۶۰٪)',
    params: { cost_shock_pct: 10, discount_pct: 5, ad_budget_change_pct: -15, conversion_boost_pct: 10, receivables_recovery_pct: 60 },
  },
]

const DEFAULT_PARAMS = {
  cost_shock_pct: 15,
  discount_pct: 5,
  ad_budget_change_pct: 0,
  conversion_boost_pct: 10,
  receivables_recovery_pct: 25,
}

const SLIDER_CONFIG = [
  { key: 'cost_shock_pct', label: 'نوسان بهای تمام‌شده / نرخ ارز', min: -20, max: 50, step: 1, accent: 'text-rose-500' },
  { key: 'discount_pct', label: 'درصد تخفیف فروش', min: 0, max: 35, step: 1, accent: 'text-amber-500' },
  { key: 'ad_budget_change_pct', label: 'تغییر بودجه تبلیغات', min: -50, max: 100, step: 5, accent: 'text-cyan-500' },
  { key: 'conversion_boost_pct', label: 'تغییر نرخ تبدیل فروش', min: -30, max: 50, step: 1, accent: 'text-emerald-500' },
  { key: 'receivables_recovery_pct', label: 'درصد وصول مطالبات معوق', min: 0, max: 100, step: 5, accent: 'text-violet-500' },
]

export default function SimulatorPage({ workspaceId, onRunSimulator, onCreateAction, theme }) {
  const [params, setParams] = useState(DEFAULT_PARAMS)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [addedSteps, setAddedSteps] = useState({})
  const timerRef = useRef(null)

  useEffect(() => {
    if (!workspaceId) return
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await onRunSimulator({ workspace_id: workspaceId, ...params })
        setResult(res)
      } catch {
        // handled via toast or fallback
      } finally {
        setLoading(false)
      }
    }, 180)
    return () => clearTimeout(timerRef.current)
  }, [workspaceId, params])

  function getRiskMeta(level) {
    switch (level) {
      case 'CRITICAL':
        return { label: 'ریسک بحرانی', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/35' }
      case 'HIGH':
        return { label: 'ریسک بالا', cls: 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/35' }
      case 'MEDIUM':
        return { label: 'ریسک متوسط', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35' }
      default:
        return { label: 'ریسک پایین / سودآور', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35' }
    }
  }

  async function handleAddRescueStep(step) {
    await onCreateAction({
      workspace_id: workspaceId,
      title: step.title,
      description: `اثر پیش‌بینی‌شده از شبیه‌ساز What-If: ${step.expected_impact}`,
      category: 'برنامه نجات شبیه‌ساز',
      impact_score: 8.8,
      urgency_score: step.urgency === 'فوری' ? 9.2 : 8.0,
      financial_impact_toman: 18000000,
    })
    setAddedSteps((prev) => ({ ...prev, [step.step]: true }))
  }

  const risk = getRiskMeta(result?.risk_level)
  const isDark = theme === 'dark'

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-amber-500" />
            شبیه‌ساز تصمیم و بحران «چه می‌شود اگر؟» (What-If Simulator)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            پیش از تصمیم‌گیری درباره نوسان ارز، تخفیف یا بودجه تبلیغات، اثر ۳۰ روزه روی سود و نقدینگی را زنده بسنجید.
          </p>
        </div>

        {/* Preset Scenario Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                setAddedSteps({})
                setParams(p.params)
              }}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
            >
              {p.label}
            </button>
          ))}
          <button
            onClick={() => setParams({ cost_shock_pct: 0, discount_pct: 0, ad_budget_change_pct: 0, conversion_boost_pct: 0, receivables_recovery_pct: 0 })}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            title="صفر کردن اسلایدرها"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Grid: Controls + Results */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left/Right Controls Panel */}
        <div className="lg:col-span-5 rounded-3xl bg-white/95 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-5 space-y-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
              متغیرهای کلیدی تصمیم‌گیری
            </h3>
            {loading && <Loader2 className="w-4 h-4 animate-spin text-amber-500" />}
          </div>

          <div className="space-y-4">
            {SLIDER_CONFIG.map((cfg) => {
              const val = params[cfg.key]
              return (
                <div
                  key={cfg.key}
                  className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800/80 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-200">{cfg.label}</span>
                    <span dir="ltr" className={`font-extrabold tabular-nums ${cfg.accent}`}>
                      {val > 0 ? `+${toFaDigits(val)}٪` : `${toFaDigits(val)}٪`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={cfg.min}
                    max={cfg.max}
                    step={cfg.step}
                    value={val}
                    onChange={(e) =>
                      setParams((prev) => ({ ...prev, [cfg.key]: Number(e.target.value) }))
                    }
                    className="w-full exec-slider"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 tabular-nums" dir="ltr">
                    <span>{cfg.min}%</span>
                    <span>{cfg.max > 0 ? `+${cfg.max}%` : `${cfg.max}%`}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right/Left Simulation Output */}
        <div className="lg:col-span-7 space-y-5">
          {/* 4 Metric Comparison Cards */}
          {result && (
            <>
              <div className="grid sm:grid-cols-2 gap-3.5">
                {[
                  {
                    label: 'درآمد ماهانه پیش‌بینی‌شده',
                    value: formatToman(result.projected?.monthly_revenue, true),
                    diff: result.deltas?.revenue_diff,
                    diffLabel: formatToman(Math.abs(result.deltas?.revenue_diff || 0), true),
                  },
                  {
                    label: 'سود خالص ماهانه',
                    value: formatToman(result.projected?.monthly_profit, true),
                    diff: result.deltas?.profit_diff,
                    diffLabel: formatToman(Math.abs(result.deltas?.profit_diff || 0), true),
                  },
                  {
                    label: 'حاشیه سود خالص',
                    value: `${toFaDigits(result.projected?.profit_margin_pct)}٪`,
                    diff: result.deltas?.margin_diff_pts,
                    diffLabel: `${toFaDigits(Math.abs(result.deltas?.margin_diff_pts || 0))} واحد درصد`,
                  },
                  {
                    label: 'نقدینگی آزاد ۳۰ روزه',
                    value: formatToman(result.projected?.cashflow_30d, true),
                    diff: result.deltas?.cashflow_diff,
                    diffLabel: formatToman(Math.abs(result.deltas?.cashflow_diff || 0), true),
                  },
                ].map((card, i) => {
                  const positive = Number(card.diff) >= 0
                  return (
                    <div
                      key={i}
                      className="rounded-2xl bg-white/95 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 shadow-xs"
                    >
                      <span className="text-xs text-slate-500 dark:text-slate-400">{card.label}</span>
                      <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {card.value}
                      </div>
                      <div
                        className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
                          positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {positive ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                        {positive ? '+' : '-'} {card.diffLabel} نسبت به وضعیت فعلی
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Comparative Chart */}
              <div className="rounded-3xl bg-white/95 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    مقایسه سود هفتگی: وضعیت فعلی در برابر سناریوی شبیه‌سازی
                  </h3>
                  <span className={`text-xs font-extrabold px-3 py-1 rounded-full border ${risk.cls}`}>
                    {risk.label}
                  </span>
                </div>

                <div className="h-64 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={result.comparison_series || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                      <XAxis dataKey="week" stroke={isDark ? '#94a3b8' : '#64748b'} fontSize={12} />
                      <YAxis
                        stroke={isDark ? '#94a3b8' : '#64748b'}
                        fontSize={11}
                        tickFormatter={(v) => `${toFaDigits((v / 1_000_000).toFixed(0))}M`}
                      />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null
                          return (
                            <div
                              dir="rtl"
                              className="rounded-xl bg-slate-900 border border-slate-700 p-3 text-xs text-white space-y-1 shadow-xl"
                            >
                              <div className="font-bold text-amber-300">{label}</div>
                              {payload.map((entry, idx) => (
                                <div key={idx} className="flex items-center justify-between gap-3">
                                  <span style={{ color: entry.color }}>{entry.name}:</span>
                                  <span className="font-bold tabular-nums">
                                    {formatToman(entry.value, true)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar
                        dataKey="baseline_profit"
                        name="سود وضعیت فعلی"
                        fill="#64748b"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="projected_profit"
                        name="سود سناریوی شبیه‌سازی"
                        fill={result.deltas?.profit_diff >= 0 ? '#10b981' : '#f43f5e'}
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* AI Summary & 3-Step Rescue Plan */}
              <div className="rounded-3xl bg-white/95 dark:bg-slate-900/80 border border-amber-400/40 p-5 space-y-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    {result.risk_level === 'CRITICAL' || result.risk_level === 'HIGH' ? (
                      <ShieldAlert className="w-5 h-5 text-rose-500" />
                    ) : (
                      <Sparkles className="w-5 h-5" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      تحلیل ریسک و برنامه نجات ۳ مرحله‌ای AI
                    </h3>
                    <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
                      {result.ai_summary}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {(result.rescue_plan || []).map((step) => (
                    <div
                      key={step.step}
                      className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center justify-center shrink-0 tabular-nums">
                          {toFaDigits(step.step)}
                        </span>
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                            {step.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                              اثر: {step.expected_impact}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              فوریت: {step.urgency}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => handleAddRescueStep(step)}
                        disabled={addedSteps[step.step]}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0 ${
                          addedSteps[step.step]
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 hover:opacity-90'
                        }`}
                      >
                        {addedSteps[step.step] ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            اضافه شد
                          </>
                        ) : (
                          <>
                            <PlusCircle className="w-3.5 h-3.5" />
                            افزودن به اقدامات
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
