import React from 'react'
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  User,
  Zap,
} from 'lucide-react'
import {
  formatToman,
  getActionStatusMeta,
  getPriorityMeta,
  toFaDigits,
} from '../../utils/format'
import KpiCard from './KpiCard'
import MorningBriefCard from './MorningBriefCard'
import TeamContextCorrelator from './TeamContextCorrelator'

export default function CommandCenter({
  overview,
  onRegenerateBrief,
  regeneratingBrief,
  onAskWhyKpi,
  onInspectMetric,
  onUpdateActionStatus,
  onOpenMessageModal,
  onGoToActions,
  onCorrelateContext,
  onCreateAction,
  onSimulateCrisis,
  onResetScenario,
  simulatingCrisis,
  onNotify,
}) {
  if (!overview) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-64 rounded-3xl bg-slate-200/70 dark:bg-slate-800/50" />
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="h-44 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
          <div className="h-44 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
          <div className="h-44 rounded-2xl bg-slate-200/70 dark:bg-slate-800/50" />
        </div>
      </div>
    )
  }

  const topActions = (overview.top_actions || []).slice(0, 3)
  const criticalCount = overview.health?.critical_count ?? 0
  const warningCount = overview.health?.warning_count ?? 0
  const completedCount = overview.health?.completed_urgent_today ?? 0

  return (
    <div className="space-y-6">
      {/* Compact Executive Alert & Live Demo Strip (replaces Health Score Gauge cleanly) */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/95 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/90 px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-300 border border-rose-500/25 text-xs font-extrabold tabular-nums">
            <AlertOctagon className="w-3.5 h-3.5" />
            {toFaDigits(criticalCount)} بحران فوری
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-xs font-extrabold tabular-nums">
            <AlertTriangle className="w-3.5 h-3.5" />
            {toFaDigits(warningCount)} هشدار فعال
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-extrabold tabular-nums">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {toFaDigits(completedCount)} اقدام تکمیل‌شده امروز
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onSimulateCrisis}
            disabled={simulatingCrisis}
            className="px-3 py-1.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            {simulatingCrisis ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Flame className="w-3.5 h-3.5" />
            )}
            تزریق بحران تستی
          </button>
          <button
            onClick={onResetScenario}
            title="بازنشانی سناریوی دمو"
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            بازنشانی
          </button>
        </div>
      </section>

      {/* TOP ROW: Full-width 10-Second Morning Brief */}
      <section>
        <MorningBriefCard
          brief={overview.brief}
          onRegenerate={onRegenerateBrief}
          regenerating={regeneratingBrief}
          onNotify={onNotify}
        />
      </section>

      {/* MIDDLE ROW: KPI Grid with Sparklines & Click-to-Ask "چرا؟" */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              شاخص‌های کلیدی عملکرد (KPIs)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              روی دکمه «چرا؟» کنار هر عدد کلیک کنید تا علت دقیق انحراف با مدرک آماری باز شود.
            </p>
          </div>
          {overview.workspace?.iran_weekend_aware && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25">
              <ShieldCheck className="w-3.5 h-3.5" />
              الگوریتم آگاه از پنجشنبه و جمعه ایران فعال است
            </span>
          )}
        </div>

        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {(overview.kpis || []).map((kpi) => (
            <KpiCard
              key={kpi.key}
              kpi={kpi}
              onAskWhy={onAskWhyKpi}
              onInspectMetric={onInspectMetric}
            />
          ))}
        </div>
      </section>

      {/* BOTTOM ROW: Top 3 Urgent Actions + Team Context Correlator */}
      <section className="grid lg:grid-cols-12 gap-5">
        {/* Urgent Actions Today */}
        <div className="lg:col-span-7 rounded-3xl bg-white/95 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/90 p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                <span className="w-7 h-7 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Zap className="w-4 h-4" />
                </span>
                ۳ اقدام فوری امروز (Review-First)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                تصمیم‌های اولویت‌بندی‌شده بر پایه اثر مالی و فوریت اجرایی.
              </p>
            </div>
            <button
              onClick={onGoToActions}
              className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
            >
              همه اقدامات
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {topActions.map((act) => {
              const prio = getPriorityMeta(act.priority_label)
              const st = getActionStatusMeta(act.status)
              const isDone = act.status === 'DONE'

              return (
                <div
                  key={act.id}
                  className={`rounded-2xl border p-4 space-y-3 transition ${
                    isDone
                      ? 'bg-emerald-500/5 border-emerald-500/25 opacity-80'
                      : 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-amber-400/50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${prio.badge} tabular-nums`}>
                          {prio.label} ({toFaDigits(act.priority_score)})
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${st.badge}`}>
                          {st.label}
                        </span>
                        {act.financial_impact_toman > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 tabular-nums">
                            اثر مالی: {formatToman(act.financial_impact_toman, true)}
                          </span>
                        )}
                      </div>
                      <h4
                        className={`font-extrabold text-sm text-slate-900 dark:text-white ${
                          isDone ? 'line-through text-slate-500' : ''
                        }`}
                      >
                        {act.title}
                      </h4>
                    </div>
                  </div>

                  <p className="text-xs leading-6 text-slate-600 dark:text-slate-400">
                    {act.rationale || act.description}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                        <User className="w-3.5 h-3.5 text-amber-500" />
                        {act.assignee_name} ({act.assignee_role})
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        {toFaDigits(act.estimated_minutes || 30)} دقیقه
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => onOpenMessageModal(act)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-200/70 dark:bg-slate-800 hover:bg-amber-400/20 text-slate-800 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-amber-500" />
                        پیش‌نویس پیام
                      </button>

                      {act.status === 'SUGGESTED' && (
                        <button
                          onClick={() => onUpdateActionStatus(act.id, 'APPROVED')}
                          className="px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 border border-sky-500/30 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          تأیید
                        </button>
                      )}

                      {!isDone && (
                        <button
                          onClick={() => onUpdateActionStatus(act.id, 'DONE')}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1 transition cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          انجام شد
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Team Messages + Excel Correlator */}
        <div className="lg:col-span-5">
          <TeamContextCorrelator
            workspaceId={overview.workspace?.id}
            teamNotes={overview.team_notes}
            onCorrelate={onCorrelateContext}
            onCreateSuggestedAction={onCreateAction}
          />
        </div>
      </section>
    </div>
  )
}
