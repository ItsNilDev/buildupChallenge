import React, { useEffect, useState } from 'react'
import { Check, Copy, MessageSquare, User, X } from 'lucide-react'
import { copyToClipboard } from '../../utils/format'
import { useModalBehavior } from '../../utils/useModalBehavior'

const TONES = [
  { id: 'formal', label: 'رسمی و اداری', desc: 'محترمانه و مستند برای اتوماسیون یا مدیران ارشد' },
  { id: 'friendly', label: 'دوستانه و تیمی', desc: 'صمیمی و انگیزشی برای هماهنگی روزمره تیم' },
  { id: 'firm', label: 'قاطع و اضطراری', desc: 'شفاف، کوتاه و زمان‌دار برای شرایط بحرانی' },
]

export default function MessageDraftModal({ action, onClose, onNotify }) {
  const [tone, setTone] = useState('friendly')
  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)

  useModalBehavior(Boolean(action), onClose)

  useEffect(() => {
    if (!action) return
    const drafts = action.draft_messages || {}
    setText(
      drafts[tone] ||
        drafts.formal ||
        drafts.friendly ||
        `سلام ${action.assignee_name || 'همکار گرامی'}، لطفاً پیگیری «${action.title}» را در اولویت امروز قرار دهید.`
    )
  }, [action, tone])

  if (!action) return null

  async function handleCopy() {
    await copyToClipboard(text)
    setCopied(true)
    onNotify?.(`متن پیام (${TONES.find((t) => t.id === tone)?.label}) کپی شد.`, 'success')
    setTimeout(() => setCopied(false), 2200)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="پیش‌نویس پیام پیگیری"
    >
      <div className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]" onClick={onClose} />

      <div className="relative z-10 w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
              <MessageSquare className="w-4 h-4" />
              پیش‌نویس آماده پیام پیگیری (تغییر لحن در لحظه)
            </span>
            <h3 className="font-semibold text-sm sm:text-base text-slate-900 mt-1">
              {action.title}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1">
              <User className="w-3.5 h-3.5" />
              گیرنده پیشنهادی: <strong className="text-slate-800">{action.assignee_name}</strong> ({action.assignee_role})
            </p>
          </div>
          <button
            type="button"
            aria-label="بستن پنجره پیش‌نویس"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Tone Selector Pills */}
          <div className="grid grid-cols-3 gap-2">
            {TONES.map((t) => {
              const active = tone === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTone(t.id)}
                  className={`rounded-xl p-3 border text-start transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-400'
                  }`}
                >
                  <div className="text-xs font-semibold">{t.label}</div>
                  <div className={`text-[10.5px] mt-0.5 leading-4 ${active ? 'text-slate-300' : 'text-slate-600'}`}>
                    {t.desc}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Editable Message Area */}
          <div className="space-y-1.5">
            <label htmlFor="draft-msg-textarea" className="text-xs font-semibold text-slate-600">
              متن پیام (قابل ویرایش قبل از کپی):
            </label>
            <textarea
              id="draft-msg-textarea"
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm leading-7 text-slate-800 focus:outline-none focus:bg-white focus:border-blue-600"
            />
          </div>

          {/* Single Clean Copy Button */}
          <button
            type="button"
            onClick={handleCopy}
            className={`w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold border flex items-center justify-center gap-2 transition cursor-pointer ${
              copied
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-900 hover:bg-slate-800 text-white border-transparent'
            }`}
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'متن پیام کپی شد!' : 'کپی متن پیام'}
          </button>
        </div>
      </div>
    </div>
  )
}
