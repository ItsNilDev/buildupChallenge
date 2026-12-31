import React, { useEffect, useRef, useState } from 'react'
import {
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
import { formatShortToman, formatToman, toFaDigits } from '../../utils/format'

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
  { key: 'cost_shock_pct', label: 'نوسان بهای تمام‌شده / نرخ ارز', min: -20, max: 50, step: 1, accent: 'text-red-600' },
  { key: 'discount_pct', label: 'درصد تخفیف فروش', min: 0, max: 35, step: 1, accent: 'text-amber-700' },
  { key: 'ad_budget_change_pct', label: 'تغییر بودجه تبلیغات', min: -50, max: 100, step: 5, accent: 'text-blue-700' },
  { key: 'conversion_boost_pct', label: 'تغییر نرخ تبدیل فروش', min: -30, max: 50, step: 1, accent: 'text-emerald-700' },
  { key: 'receivables_recovery_pct', label: 'درصد وصول مطالبات معوق', min: 0, max: 100, step: 5, accent: 'text-indigo-700' },
]

export default function SimulatorPage({
  workspaceId,
  useOpsBaseline = false,
  baselineLabel = '',
  onRunSimulator,
  onCreateAction,
}) {
  const [params, setParams] = useState(DEFAULT_PARAMS)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [addedSteps, setAddedSteps] = useState({})
  const timerRef = useRef(null)
  const abortRef = useRef(null)
  const seqRef = useRef(0)

  useEffect(() => {
    if (!workspaceId && !useOpsBaseline) return undefined
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(async () => {
      const seq = ++seqRef.current
      if (abortRef.current) abortRef.current.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setLoading(true)
      try {
        const res = await onRunSimulator(
          {
            workspace_id: workspaceId || undefined,
            use_ops_baseline: Boolean(useOpsBaseline),
            ...params,
          },
          { signal: controller.signal }
        )
        if (seq === seqRef.current) {
          setResult(res)
        }
      } catch (err) {
        if (err?.name !== 'AbortError' && seq === seqRef.current) {
          // keep previous valid result on transient error
        }
      } finally {
        if (seq === seqRef.current) {
          setLoading(false)
        }
      }
    }, 220)
    return () => {
      clearTimeout(timerRef.current)
      abortRef.current?.abort()
    }
  }, [workspaceId, useOpsBaseline, params, onRunSimulator])

  function getRiskMeta(level) {
    switch (level) {
      case 'CRITICAL':
        return { label: 'ریسک بحرانی', cls: 'bg-red-50 text-red-700 border-red-200' }
      case 'HIGH':
        return { label: 'ریسک بالا', cls: 'bg-orange-50 text-orange-700 border-orange-200' }
      case 'MEDIUM':
        return { label: 'ریسک متوسط', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
      default:
        return { label: 'ریسک پایین / سودآور', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
    }
  }

  async function handleAddRescueStep(step) {
    try {
      await onCreateAction({
        workspace_id: workspaceId,
        title: step.title,
        description: `اثر پیش‌بینی‌شده از شبیه‌ساز What-If: ${step.expected_impact}`,
        category: 'برنامه نجات شبیه‌ساز',
        impact_score: 9,
        urgency_score: step.urgency === 'فوری' ? 9 : 8,
        financial_impact_toman: 18000000,
      })
      setAddedSteps((prev) => ({ ...prev, [step.step]: true }))
    } catch {
      // toast already shown by parent
    }
  }

  const risk = getRiskMeta(result?.risk_level)

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-blue-600" strokeWidth={1.7} />
            شبیه‌ساز تصمیم و بحران «چه می‌شود اگر؟»
            {baselineLabel && (
              <span className="text-[11.5px] font-medium px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                مبنا: {baselineLabel}
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            پیش از تصمیم‌گیری درباره نوسان ارز، تخفیف یا بودجه تبلیغات، اثر ۳۰ روزه روی سود و نقدینگی را زنده بسنجید.
          </p>
        </div>

        {/* Preset Scenario Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setAddedSteps({})
                setParams(p.params)
              }}
              className="h-8 px-3 rounded-lg bg-white border border-slate-200 hover:border-slate-400 text-xs font-medium text-slate-700 transition cursor-pointer"
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() =>
              setParams({
                cost_shock_pct: 0,
                discount_pct: 0,
                ad_budget_change_pct: 0,
                conversion_boost_pct: 0,
                receivables_recovery_pct: 0,
              })
            }
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
            title="صفر کردن اسلایدرها"
            aria-label="صفر کردن اسلایدرها"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Grid: Controls + Results */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Controls Panel */}
        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm text-slate-900">
              متغیرهای کلیدی تصمیم‌گیری
            </h3>
            {loading && <Loader2 className="w-4 h-4 animate-spin text-blue-600" />}
          </div>

          <div className="space-y-3.5">
            {SLIDER_CONFIG.map((cfg) => {
              const val = params[cfg.key]
              const minLabel = cfg.min < 0 ? `−${toFaDigits(Math.abs(cfg.min))}٪` : `${toFaDigits(cfg.min)}٪`
              const maxLabel = cfg.max > 0 ? `+${toFaDigits(cfg.max)}٪` : `${toFaDigits(cfg.max)}٪`
              const valLabel =
                val > 0
                  ? `+${toFaDigits(val)}٪`
                  : val < 0
                    ? `−${toFaDigits(Math.abs(val))}٪`
                    : '۰٪'
              return (
                <div
                  key={cfg.key}
                  className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`sim-${cfg.key}`} className="font-semibold text-slate-800">
                      {cfg.label}
                    </label>
                    <bdi dir="ltr" className={`font-semibold tabular-nums ${cfg.accent}`}>
                      {valLabel}
                    </bdi>
                  </div>
                  {/* dir="ltr" matches min on left and max on right identically! */}
                  <input
                    id={`sim-${cfg.key}`}
                    type="range"
                    dir="ltr"
                    min={cfg.min}
                    max={cfg.max}
                    step={cfg.step}
                    value={val}
                    onChange={(e) =>
                      setParams((prev) => ({ ...prev, [cfg.key]: Number(e.target.value) }))
                    }
                    className="w-full exec-slider cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] text-slate-600 tabular-nums" dir="ltr">
                    <span>{minLabel}</span>
                    <span>{maxLabel}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Simulation Output */}
        <div className="lg:col-span-7 space-y-5">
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
                      className="rounded-xl bg-white border border-slate-200/80 p-4 space-y-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                    >
                      <span className="text-xs text-slate-600">{card.label}</span>
                      <div className="text-xl font-semibold text-slate-900 tabular-nums">
                        {card.value}
                      </div>
                      <div
                        className={`inline-flex items-center gap-1 text-xs font-medium tabular-nums ${
                          positive ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {positive ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                        {positive ? 'افزایش' : 'کاهش'} {card.diffLabel} نسبت به وضعیت فعلی
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Comparative Chart */}
              <div className="rounded-2xl bg-white border border-slate-200/80 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-sm text-slate-900">
                    مقایسه سود هفتگی: وضعیت فعلی در برابر سناریوی شبیه‌سازی
                  </h3>
                  <span className={`text-xs font-semibold px-3 py-1 rounded-full border ${risk.cls}`}>
                    {risk.label}
                  </span>
                </div>

                <div className="h-64 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={result.comparison_series || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="week" stroke="#64748b" fontSize={12} />
                      <YAxis
                        stroke="#64748b"
                        fontSize={11}
                        width={68}
                        tickFormatter={(v) => formatShortToman(v)}
                      />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null
                          return (
                            <div
                              dir="rtl"
                              className="rounded-xl bg-slate-900 border border-slate-700 p-3 text-xs text-white space-y-1 shadow-xl"
                            >
                              <div className="font-semibold text-blue-300">{label}</div>
                              {payload.map((entry, idx) => (
                                <div key={idx} className="flex items-center justify-between gap-3">
                                  <span style={{ color: entry.color }}>{entry.name}:</span>
                                  <span className="font-semibold tabular-nums">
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
                        radius={[5, 5, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="projected_profit"
                        name="سود سناریوی شبیه‌سازی"
                        fill={result.deltas?.profit_diff >= 0 ? '#059669' : '#dc2626'}
                        radius={[5, 5, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* AI Summary & 3-Step Rescue Plan */}
              <div className="rounded-2xl bg-white border border-slate-200/80 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    {result.risk_level === 'CRITICAL' || result.risk_level === 'HIGH' ? (
                      <ShieldAlert className="w-5 h-5 text-red-600" />
                    ) : (
                      <Sparkles className="w-5 h-5 text-blue-600" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-sm text-slate-900">
                      تحلیل ریسک و برنامه پیشنهادی ۳ مرحله‌ای
                    </h3>
                    <p className="text-xs leading-6 text-slate-600">
                      {result.ai_summary}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {(result.rescue_plan || []).map((step) => (
                    <div
                      key={step.step}
                      className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <span className="w-6 h-6 rounded-full bg-slate-900 text-white font-semibold text-xs flex items-center justify-center shrink-0 tabular-nums">
                          {toFaDigits(step.step)}
                        </span>
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-slate-900">
                            {step.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="text-emerald-700 font-medium">
                              اثر: {step.expected_impact}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700 text-[10px] font-medium">
                              فوریت: {step.urgency}
                            </span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={addedSteps[step.step]}
                        onClick={() => handleAddRescueStep(step)}
                        className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
                          addedSteps[step.step]
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-900 hover:bg-slate-800 text-white'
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
