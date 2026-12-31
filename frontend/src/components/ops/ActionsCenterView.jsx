import React, { useMemo, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Columns3,
  Copy,
  ListChecks,
  User,
  X,
} from 'lucide-react'
import {
  copyToClipboard,
  formatShortToman,
  formatToman,
  toFaDigits,
} from '../../utils/format'
import { useModalBehavior } from '../../utils/useModalBehavior'
import ActionsPage from '../actions/ActionsPage'

const DEPTS = [
  { id: 'all', label: 'همه بخش‌ها' },
  { id: 'finance', label: 'مالی' },
  { id: 'inventory', label: 'انبار' },
  { id: 'logistics', label: 'لجستیک' },
  { id: 'sales', label: 'فروش' },
  { id: 'customers', label: 'مشتریان' },
]

export default function ActionsCenterView({
  opsActions = [],
  focusedOpsActionId = null,
  onClearFocusedOpsAction,
  onExecuteOpsAction,
  // ModirYar AI Kanban actions
  aiActions = [],
  teamMembers = [],
  health,
  onUpdateAiAction,
  onCreateAiAction,
  onReprioritizeAiActions,
  onOpenMessageModal,
  onNotify,
}) {
  const [mode, setMode] = useState('ops') // 'ops' | 'kanban'
  const [deptFilter, setDeptFilter] = useState('all')
  const [selectedModal, setSelectedModal] = useState(null)
  const [draftText, setDraftText] = useState('')
  const [noteText, setNoteText] = useState('')
  const [copied, setCopied] = useState(false)
  const [executing, setExecuting] = useState(false)

  useModalBehavior(Boolean(selectedModal), () => setSelectedModal(null))

  // Open modal automatically if jumped from a message/alert
  React.useEffect(() => {
    if (!focusedOpsActionId) return
    const found = opsActions.find((a) => a.id === focusedOpsActionId)
    if (found) {
      setMode('ops')
      openModal(found)
      onClearFocusedOpsAction?.()
    }
  }, [focusedOpsActionId, opsActions])

  function openModal(act) {
    setSelectedModal(act)
    setDraftText(act.draft_content || '')
    setNoteText(act.note || '')
    setCopied(false)
  }

  const filteredOps = useMemo(() => {
    return opsActions.filter((a) => deptFilter === 'all' || a.department === deptFilter)
  }, [opsActions, deptFilter])

  const doneCount = opsActions.filter((a) => a.status === 'done').length

  async function handleCopy() {
    await copyToClipboard(draftText)
    setCopied(true)
    onNotify?.('متن پیش‌نویس کپی شد', 'success')
    setTimeout(() => setCopied(false), 1800)
  }

  async function handleConfirmExecute() {
    if (!selectedModal || executing) return
    setExecuting(true)
    try {
      const originalDraft = (selectedModal.draft_content || '').trim()
      const editedDraft = (draftText || '').trim()
      const cleanNote = (noteText || '').trim()
      let finalNote = cleanNote
      if (editedDraft && editedDraft !== originalDraft) {
        const snippet = editedDraft.length > 260 ? `${editedDraft.slice(0, 260)}...` : editedDraft
        finalNote = cleanNote
          ? `${cleanNote} | متن ویرایش‌شده: ${snippet}`
          : `متن ویرایش‌شده: ${snippet}`
      }
      await onExecuteOpsAction(selectedModal.id, finalNote)
      setSelectedModal(null)
    } finally {
      setExecuting(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Mode Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-white border border-slate-200 p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setMode('ops')}
            className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              mode === 'ops' ? 'bg-[#0f172a] text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ListChecks className="w-4 h-4" strokeWidth={1.65} />
            صف اقدامات عملیاتی ({toFaDigits(doneCount)} از {toFaDigits(opsActions.length)})
          </button>
          <button
            type="button"
            onClick={() => setMode('kanban')}
            className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              mode === 'kanban' ? 'bg-[#0f172a] text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns3 className="w-4 h-4" strokeWidth={1.65} />
            کانبان و پیش‌نویس ۳ لحنی ({toFaDigits(aiActions.length)})
          </button>
        </div>
      </div>

      {mode === 'ops' ? (
        <article className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15.5px] font-semibold text-slate-900">
              صف اقدامات اولویت‌دار امروز (P0 / P1 / P2)
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {DEPTS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDeptFilter(d.id)}
                  className={`h-7 px-2.5 rounded-md text-[12px] font-medium border cursor-pointer ${
                    deptFilter === d.id
                      ? 'bg-[#0f172a] text-white border-[#0f172a]'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {filteredOps.map((act) => {
              const isDone = act.status === 'done'
              const prioCls =
                act.priority === 'P0'
                  ? 'bg-slate-900 text-white'
                  : act.priority === 'P1'
                  ? 'bg-slate-200 text-slate-800'
                  : 'bg-slate-100 text-slate-600'

              return (
                <div
                  key={act.id}
                  className={`rounded-xl border p-4 space-y-2.5 transition-colors ${
                    isDone
                      ? 'bg-slate-50/70 border-slate-200/70 opacity-75'
                      : 'bg-white border-slate-200/80 hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <bdi dir="ltr" className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold ${prioCls}`}>
                        {act.priority}
                      </bdi>
                      <span className="text-[11.5px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                        {act.department_label}
                      </span>
                      <span className="text-[11.5px] text-slate-500 inline-flex items-center gap-1">
                        <User className="w-3.5 h-3.5" />
                        {act.assignee}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {act.impact_toman > 0 && (
                        <span className="text-[12px] font-semibold text-slate-800 tabular-nums">
                          اثر مالی: {formatShortToman(act.impact_toman)} تومان
                        </span>
                      )}
                      {isDone && (
                        <span className="text-[11.5px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          اجرا شد
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className={`text-[14.5px] font-semibold m-0 ${isDone ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                    {toFaDigits(act.title)}
                  </h3>
                  <p className="text-[12.5px] text-slate-600 m-0 leading-6">{toFaDigits(act.why)}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                    <span className="text-[12px] text-slate-500">{act.draft_title}</span>
                    <button
                      type="button"
                      onClick={() => openModal(act)}
                      className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium cursor-pointer ${
                        isDone
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                    >
                      {isDone ? 'مشاهده پیش‌نویس' : 'بررسی پیش‌نویس و اجرا'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </article>
      ) : (
        <ActionsPage
          actions={aiActions}
          teamMembers={teamMembers}
          health={health}
          onUpdateAction={onUpdateAiAction}
          onCreateAction={onCreateAiAction}
          onReprioritize={onReprioritizeAiActions}
          onOpenMessageModal={onOpenMessageModal}
        />
      )}

      {/* Prototype Action Draft & Execution Modal */}
      {selectedModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="بررسی پیش‌نویس و اجرای اقدام"
        >
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]" onClick={() => setSelectedModal(null)} />
          <div className="relative z-10 w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[11.5px]">
                  <bdi dir="ltr" className="px-2 py-0.5 rounded bg-red-600 text-white font-mono font-semibold">
                    {selectedModal.priority}
                  </bdi>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {selectedModal.department_label}
                  </span>
                  <span className="text-slate-500">مسئول: {selectedModal.assignee}</span>
                </div>
                <h3 className="font-semibold text-[15px] text-slate-900 m-0">
                  {toFaDigits(selectedModal.title)}
                </h3>
              </div>
              <button
                type="button"
                aria-label="بستن پنجره اقدام"
                onClick={() => setSelectedModal(null)}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-[13px]">
              <p className="text-slate-600 m-0 leading-6">{toFaDigits(selectedModal.why)}</p>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2 flex items-center justify-between">
                <span className="text-slate-500">اثر مالی برآوردشده</span>
                <strong className="font-semibold text-slate-900 tabular-nums">
                  {formatToman(selectedModal.impact_toman)}
                </strong>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-medium text-slate-700">
                    {selectedModal.draft_title || 'پیش‌نویس آماده'}
                  </label>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="h-7 px-2.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'کپی شد' : 'کپی متن'}
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 p-3 text-[13px] leading-6 focus:outline-none focus:bg-white focus:border-blue-600"
                />
              </div>

              <label className="block space-y-1">
                <span className="text-[12px] font-medium text-slate-600">یادداشت پیگیری مدیر (اختیاری)</span>
                <input
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="یادداشت ثبت در تاریخچه..."
                  className="w-full h-9 rounded-lg border border-slate-200 px-3"
                />
              </label>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedModal(null)}
                className="h-9 px-4 rounded-lg bg-white border border-slate-200 text-slate-700 text-[13px] font-medium cursor-pointer"
              >
                انصراف
              </button>
              {selectedModal.status !== 'done' && (
                <button
                  type="button"
                  disabled={executing}
                  onClick={handleConfirmExecute}
                  className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[13px] font-medium cursor-pointer"
                >
                  {executing ? 'در حال ثبت...' : 'تأیید و ثبت اجرا'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
