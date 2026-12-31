import React, { useEffect, useState } from 'react'
import { Check, Copy, MessageSquare, Send, User, X } from 'lucide-react'
import { copyToClipboard } from '../../utils/format'

const TONES = [
  { id: 'formal', label: 'رسمی و اداری', desc: 'محترمانه و مستند برای اتوماسیون یا مدیران ارشد' },
  { id: 'friendly', label: 'دوستانه و تیمی', desc: 'صمیمی و انگیزشی برای هماهنگی روزمره تیم' },
  { id: 'firm', label: 'قاطع و اضطراری', desc: 'شفاف، کوتاه و زمان‌دار برای شرایط بحرانی' },
]

const CHANNELS = ['بله', 'ایتا', 'تلگرام', 'واتساپ']

export default function MessageDraftModal({ action, onClose, onNotify }) {
  const [tone, setTone] = useState('friendly')
  const [text, setText] = useState('')
  const [copiedChannel, setCopiedChannel] = useState('')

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

  async function handleCopy(channelLabel) {
    await copyToClipboard(text)
    setCopiedChannel(channelLabel)
    onNotify?.(`پیش‌نویس پیام (${TONES.find((t) => t.id === tone)?.label}) برای ${channelLabel} کپی شد.`, 'success')
    setTimeout(() => setCopiedChannel(''), 2200)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs" onClick={onClose} />

      <div className="relative z-10 w-full max-w-xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-600 dark:text-amber-400">
              <MessageSquare className="w-4 h-4" />
              پیش‌نویس آماده پیام پیگیری (تغییر لحن در لحظه)
            </span>
            <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white mt-1">
              {action.title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
              <User className="w-3.5 h-3.5" />
              گیرنده پیشنهادی: <strong className="text-slate-700 dark:text-slate-200">{action.assignee_name}</strong> ({action.assignee_role})
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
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
                  onClick={() => setTone(t.id)}
                  className={`rounded-2xl p-3 border text-right transition cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-400/60'
                  }`}
                >
                  <div className="text-xs font-extrabold">{t.label}</div>
                  <div className={`text-[10px] mt-0.5 leading-4 ${active ? 'text-slate-900/75' : 'text-slate-400'}`}>
                    {t.desc}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Editable Message Area */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
              متن پیام (قابل ویرایش قبل از کپی):
            </label>
            <textarea
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-sm leading-7 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </div>

          {/* 1-Click Copy for Iranian & Global Messengers */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5 text-emerald-500" />
              کپی یک‌کلیکی آماده ارسال در پیام‌رسان:
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CHANNELS.map((ch) => {
                const isCopied = copiedChannel === ch
                return (
                  <button
                    key={ch}
                    onClick={() => handleCopy(ch)}
                    className={`py-2.5 px-2.5 rounded-xl text-[11px] font-extrabold border flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer ${
                      isCopied
                        ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-amber-400 hover:text-slate-950 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {isCopied ? 'کپی شد!' : `کپی برای ${ch}`}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
