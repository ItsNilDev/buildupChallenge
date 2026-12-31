import React, { useState } from 'react'
import { PlusCircle, X } from 'lucide-react'
import { toFaDigits } from '../../utils/format'

export default function CreateActionModal({ open, teamMembers = [], onClose, onCreate }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('عملیات')
  const [assigneeName, setAssigneeName] = useState(teamMembers?.[0]?.name || '')
  const [assigneeRole, setAssigneeRole] = useState(teamMembers?.[0]?.role || 'مسئول پیگیری')
  const [impact, setImpact] = useState(8)
  const [urgency, setUrgency] = useState(8)
  const [financialImpact, setFinancialImpact] = useState('10000000')
  const [estimatedMinutes, setEstimatedMinutes] = useState('30')
  const [submitting, setSubmitting] = useState(false)

  if (!open) return null

  const livePriority = Math.round((0.55 * Number(impact) + 0.45 * Number(urgency)) * 10)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!title.trim() || submitting) return
    setSubmitting(true)
    try {
      await onCreate({
        title: title.trim(),
        description: description.trim(),
        category,
        assignee_name: assigneeName || 'مسئول تیم',
        assignee_role: assigneeRole || 'عملیات',
        impact_score: Math.round(Number(impact)),
        urgency_score: Math.round(Number(urgency)),
        financial_impact_toman: Number(financialImpact || 0),
        estimated_minutes: Number(estimatedMinutes || 30),
      })
      setTitle('')
      setDescription('')
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs" onClick={onClose} />

      <div className="relative z-10 w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-amber-500" />
            ثبت اقدام دستی جدید
          </h3>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300">عنوان اقدام *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: پیگیری توافق تخفیف حجمی با تأمین‌کننده اصلی"
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300">توضیحات</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="جزئیات کوتاه برای مسئول اجرا..."
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300">مسئول انجام</label>
              <input
                type="text"
                list="team-members-list"
                value={assigneeName}
                onChange={(e) => {
                  const val = e.target.value
                  setAssigneeName(val)
                  const match = teamMembers.find((m) => m.name === val)
                  if (match) setAssigneeRole(match.role)
                }}
                placeholder="نام مسئول"
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <datalist id="team-members-list">
                {teamMembers.map((m, i) => (
                  <option key={i} value={m.name} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300">دسته‌بندی</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="فنی و پرداخت">فنی و پرداخت</option>
                <option value="انبار و تأمین">انبار و تأمین</option>
                <option value="پشتیبانی و مشتری">پشتیبانی و مشتری</option>
                <option value="مارکتینگ">مارکتینگ</option>
                <option value="مالی و نقدینگی">مالی و نقدینگی</option>
                <option value="عملیات">عملیات</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                اثر مالی تخمینی (تومان)
              </label>
              <input
                type="number"
                dir="ltr"
                value={financialImpact}
                onChange={(e) => setFinancialImpact(e.target.value)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                زمان تخمینی (دقیقه)
              </label>
              <input
                type="number"
                dir="ltr"
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white tabular-nums"
              />
            </div>
          </div>

          {/* Impact x Urgency sliders */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-600 dark:text-slate-300">
                امتیاز اولویت محاسبه‌شده:
              </span>
              <span className="font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                {toFaDigits(livePriority)} / ۱۰۰
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>اثرگذاری (Impact)</span>
                  <span className="font-bold tabular-nums">{toFaDigits(impact)}/۱۰</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={impact}
                  onChange={(e) => setImpact(e.target.value)}
                  className="w-full exec-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>فوریت (Urgency)</span>
                  <span className="font-bold tabular-nums">{toFaDigits(urgency)}/۱۰</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value)}
                  className="w-full exec-slider"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={!title.trim() || submitting}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-extrabold text-xs cursor-pointer"
            >
              ثبت در صف اقدامات
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
