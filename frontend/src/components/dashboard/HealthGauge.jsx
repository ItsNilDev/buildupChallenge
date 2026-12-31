import React from 'react'
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Database,
  Flame,
  Loader2,
  RotateCcw,
} from 'lucide-react'
import { toFaDigits } from '../../utils/format'

export default function HealthGauge({
  health,
  dataQualityScore = 96,
  onSimulateCrisis,
  onResetScenario,
  simulating = false,
}) {
  const score = Math.max(0, Math.min(100, Number(health?.score ?? 74)))
  const radius = 56
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (score / 100) * circumference

  let strokeColor = '#10b981'
  let ringBg = 'rgba(16, 185, 129, 0.14)'
  let badgeClass = 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
  if (score < 55) {
    strokeColor = '#f43f5e'
    ringBg = 'rgba(244, 63, 94, 0.14)'
    badgeClass = 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30'
  } else if (score < 78) {
    strokeColor = '#f59e0b'
    ringBg = 'rgba(245, 158, 11, 0.14)'
    badgeClass = 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
  }

  return (
    <div className="rounded-3xl bg-white/95 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/90 p-5 flex flex-col justify-between gap-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-extrabold text-sm text-slate-900 dark:text-white">
            امتیاز سلامت کسب‌وکار
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            محاسبه زنده بر اساس ناهنجاری‌های باز و اقدامات
          </p>
        </div>
        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${badgeClass}`}>
          {health?.status_fa || 'نیازمند توجه'}
        </span>
      </div>

      {/* Animated Circular Gauge */}
      <div className="flex items-center justify-center py-1">
        <div className="relative w-36 h-36 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 136 136">
            <circle
              cx="68"
              cy="68"
              r={radius}
              fill="none"
              stroke={ringBg}
              strokeWidth="12"
            />
            <circle
              cx="68"
              cy="68"
              r={radius}
              fill="none"
              stroke={strokeColor}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-700 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span
              className="text-4xl font-extrabold tabular-nums tracking-tight"
              style={{ color: strokeColor }}
            >
              {toFaDigits(score)}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium tabular-nums">
              از ۱۰۰
            </span>
          </div>
        </div>
      </div>

      {/* Breakdown Chips */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-rose-500/8 border border-rose-500/20 px-2 py-2">
          <div className="flex items-center justify-center gap-1 text-rose-600 dark:text-rose-400 font-extrabold text-sm tabular-nums">
            <AlertOctagon className="w-3.5 h-3.5" />
            {toFaDigits(health?.critical_count ?? 0)}
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">بحران باز</p>
        </div>

        <div className="rounded-xl bg-amber-500/8 border border-amber-500/20 px-2 py-2">
          <div className="flex items-center justify-center gap-1 text-amber-600 dark:text-amber-400 font-extrabold text-sm tabular-nums">
            <AlertTriangle className="w-3.5 h-3.5" />
            {toFaDigits(health?.warning_count ?? 0)}
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">هشدار</p>
        </div>

        <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 px-2 py-2">
          <div className="flex items-center justify-center gap-1 text-emerald-600 dark:text-emerald-400 font-extrabold text-sm tabular-nums">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {toFaDigits(health?.completed_urgent_today ?? 0)}
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">تکمیل‌شده</p>
        </div>
      </div>

      {/* Footer: Data quality + Quick demo crisis trigger */}
      <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
          <Database className="w-3.5 h-3.5 text-cyan-500" />
          کیفیت داده: {toFaDigits(dataQualityScore)}٪
        </span>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onSimulateCrisis}
            disabled={simulating}
            title="تزریق یک افت ناگهانی تستی برای نمایش زنده به داوران"
            className="px-2.5 py-1.5 rounded-lg bg-rose-500/12 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/25 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
          >
            {simulating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Flame className="w-3 h-3" />}
            تزریق بحران
          </button>
          <button
            onClick={onResetScenario}
            title="بازنشانی سناریو به حالت اولیه"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
