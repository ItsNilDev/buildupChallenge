import React, { useMemo, useState } from 'react'
import {
  Archive,
  Check,
  CheckCircle2,
  Clock,
  Columns3,
  ListOrdered,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react'
import {
  formatToman,
  getActionStatusMeta,
  getPriorityMeta,
  toFaDigits,
} from '../../utils/format'
import CreateActionModal from './CreateActionModal'

export default function ActionsPage({
  actions = [],
  teamMembers = [],
  health,
  onUpdateAction,
  onCreateAction,
  onReprioritize,
  onOpenMessageModal,
}) {
  const [viewMode, setViewMode] = useState('list') // 'list' | 'kanban'
  const [priorityFilter, setPriorityFilter] = useState('ALL')
  const [reprioritizing, setReprioritizing] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)

  const filteredActions = useMemo(() => {
    return actions.filter((a) => {
      if (a.status === 'DISMISSED') return false
      if (priorityFilter !== 'ALL' && a.priority_label !== priorityFilter) return false
      return true
    })
  }, [actions, priorityFilter])

  async function handleReprioritize() {
    setReprioritizing(true)
    try {
      await onReprioritize()
    } finally {
      setReprioritizing(false)
    }
  }

  function renderActionCard(act, compact = false) {
    const prio = getPriorityMeta(act.priority_label)
    const st = getActionStatusMeta(act.status)
    const isDone = act.status === 'DONE'

    return (
      <div
        key={act.id}
        className={`rounded-2xl border p-4 space-y-3 transition ${
          isDone
            ? 'bg-emerald-500/6 border-emerald-500/25'
            : 'bg-white dark:bg-slate-900/90 border-slate-200 dark:border-slate-800 hover:border-amber-400/50 shadow-xs'
        }`}
      >
        {/* Badges row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border tabular-nums ${prio.badge}`}>
              {prio.label} · {toFaDigits(act.priority_score)}
            </span>
            {!compact && (
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${st.badge}`}>
                {st.label}
              </span>
            )}
            {act.category && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                {act.category}
              </span>
            )}
          </div>

          {act.financial_impact_toman > 0 && (
            <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
              اثر مالی: {formatToman(act.financial_impact_toman, true)}
            </span>
          )}
        </div>

        {/* Title & rationale */}
        <div className="space-y-1">
          <h4
            className={`font-extrabold text-sm leading-6 ${
              isDone ? 'line-through text-slate-500' : 'text-slate-900 dark:text-white'
            }`}
          >
            {act.title}
          </h4>
          <p className="text-xs leading-6 text-slate-600 dark:text-slate-400">
            {act.rationale || act.description}
          </p>
        </div>

        {/* Evidence badge */}
        {act.evidence_badge && (
          <div className="text-[10px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
            <span className="truncate">{act.evidence_badge}</span>
          </div>
        )}

        {/* Assignee & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-300">
              <User className="w-3.5 h-3.5 text-amber-500" />
              {act.assignee_name}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {toFaDigits(act.estimated_minutes || 30)} دقیقه
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => onOpenMessageModal(act)}
              className="px-2.5 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 text-amber-700 dark:text-amber-300 border border-amber-400/30 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              پیام آماده
            </button>

            {act.status === 'SUGGESTED' && (
              <button
                onClick={() => onUpdateAction(act.id, { status: 'APPROVED' })}
                className="px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 border border-sky-500/30 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                تأیید
              </button>
            )}

            {!isDone && (
              <button
                onClick={() => onUpdateAction(act.id, { status: 'DONE' })}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1 transition cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                انجام شد
              </button>
            )}

            {!isDone && (
              <button
                onClick={() => onUpdateAction(act.id, { status: 'DISMISSED' })}
                title="تعویق / بایگانی"
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:text-rose-500 text-slate-400 transition cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  const kanbanCols = [
    {
      id: 'SUGGESTED',
      title: 'پیشنهاد هوش مصنوعی',
      accent: 'border-t-amber-400',
      items: filteredActions.filter((a) => a.status === 'SUGGESTED'),
    },
    {
      id: 'APPROVED',
      title: 'تأیید شده / در حال اجرا',
      accent: 'border-t-sky-500',
      items: filteredActions.filter((a) => a.status === 'APPROVED' || a.status === 'IN_PROGRESS'),
    },
    {
      id: 'DONE',
      title: 'تکمیل‌شده امروز (+۴ سلامت)',
      accent: 'border-t-emerald-500',
      items: filteredActions.filter((a) => a.status === 'DONE'),
    },
  ]

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            صف اولویت‌بندی و کارت‌های اقدام اجرایی (Review-First)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            رتبه‌بندی الگوریتمی بر اساس اثرگذاری × فوریت • امتیاز سلامت فعلی:{' '}
            <strong className="text-amber-500 tabular-nums">{toFaDigits(health?.score ?? 68)} / ۱۰۰</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleReprioritize}
            disabled={reprioritizing}
            className="px-3.5 py-2 rounded-xl bg-cyan-500/12 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            {reprioritizing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            اولویت‌بندی مجدد هوشمند
          </button>

          <button
            onClick={() => setCreateOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            افزودن اقدام دستی
          </button>
        </div>
      </div>

      {/* Filter + View Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'ALL', label: 'همه اولویت‌ها' },
            { id: 'URGENT', label: 'فوری' },
            { id: 'HIGH', label: 'بالا' },
            { id: 'MEDIUM', label: 'متوسط' },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setPriorityFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                priorityFilter === f.id
                  ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setViewMode('list')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'list'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500'
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5" />
            لیست اولویت‌دار
          </button>
          <button
            onClick={() => setViewMode('kanban')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'kanban'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            کانبان اجرایی
          </button>
        </div>
      </div>

      {/* View Content */}
      {viewMode === 'list' ? (
        <div className="grid lg:grid-cols-2 gap-4">
          {filteredActions.map((act) => renderActionCard(act, false))}
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-4 items-start">
          {kanbanCols.map((col) => (
            <div
              key={col.id}
              className={`rounded-3xl bg-slate-100/70 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 border-t-4 ${col.accent} p-3.5 space-y-3`}
            >
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                  {col.title}
                </h3>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                  {toFaDigits(col.items.length)}
                </span>
              </div>
              <div className="space-y-3">
                {col.items.length > 0 ? (
                  col.items.map((act) => renderActionCard(act, true))
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-400">
                    موردی در این ستون نیست
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <CreateActionModal
        open={createOpen}
        teamMembers={teamMembers}
        onClose={() => setCreateOpen(false)}
        onCreate={onCreateAction}
      />
    </div>
  )
}
