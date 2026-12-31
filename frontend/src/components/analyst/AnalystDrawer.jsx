import React, { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  Bot,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  PlusCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { toFaDigits } from '../../utils/format'

const QUICK_PROMPTS = [
  'علت افت امروز و اولویت اول چیست؟',
  'بیشترین ریسک مالی کجاست؟',
  'برنامه ضربتی ۴۸ ساعته بده',
]

export default function AnalystDrawer({
  open,
  workspaceId,
  focusedKpi,
  onClearFocus,
  messages = [],
  onSendMessage,
  onClearHistory,
  onAddProposedAction,
  onClose,
  onNotify,
}) {
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [listening, setListening] = useState(false)
  const [addedIds, setAddedIds] = useState({})
  const endRef = useRef(null)
  const recognitionRef = useRef(null)
  const lastAutoAskedRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  // Automatically ask when opened via a KPI's "چرا؟" Click-to-Ask button
  useEffect(() => {
    if (!open || !focusedKpi) return
    const token = `${workspaceId}:${focusedKpi.key}:${focusedKpi._triggerId || ''}`
    if (lastAutoAskedRef.current === token) return
    lastAutoAskedRef.current = token
    handleAsk(`چرا شاخص «${focusedKpi.title}» تغییر کرده است و بهترین اقدام فوری چیست؟`, focusedKpi.key)
  }, [open, focusedKpi])

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop()
        } catch {
          // ignore
        }
      }
    }
  }, [])

  async function handleAsk(questionText, kpiKeyOverride = undefined) {
    const q = (questionText ?? input).trim()
    if (!q || loading) return
    setInput('')
    setLoading(true)
    try {
      await onSendMessage({
        workspace_id: workspaceId,
        message: q,
        kpi_key: kpiKeyOverride !== undefined ? kpiKeyOverride : focusedKpi?.key || undefined,
      })
    } finally {
      setLoading(false)
    }
  }

  function handleToggleVoice() {
    const SpeechRec =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition)
    if (!SpeechRec) {
      onNotify?.('مرورگر شما از ورودی صوتی فارسی (Web Speech API) پشتیبانی نمی‌کند (Chrome توصیه می‌شود).', 'warning')
      return
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop()
      setListening(false)
      return
    }

    const rec = new SpeechRec()
    rec.lang = 'fa-IR'
    rec.interimResults = true
    rec.maxAlternatives = 1

    rec.onstart = () => setListening(true)
    rec.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0]?.transcript || '')
        .join(' ')
      setInput(transcript)
    }
    rec.onerror = () => {
      setListening(false)
      onNotify?.('دسترسی میکروفون برقرار نشد یا صدایی تشخیص داده نشد.', 'warning')
    }
    rec.onend = () => setListening(false)
    recognitionRef.current = rec
    rec.start()
  }

  async function handleAddAction(msgId, actionObj) {
    await onAddProposedAction({
      ...actionObj,
      workspace_id: workspaceId,
    })
    setAddedIds((prev) => ({ ...prev, [msgId]: true }))
  }

  if (!open) return null

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={onClose}
      />

      <aside className="relative z-10 w-full max-w-lg bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-md shadow-amber-500/20">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                تحلیلگر هوشمند متصل به داده‌ها
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                پاسخ مستند با اعداد قطعی، Evidence Badge و ورودی صوتی فارسی
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button
                onClick={onClearHistory}
                title="پاک‌سازی تاریخچه"
                className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Focused KPI pill (from Click-to-Ask "چرا؟") */}
        {focusedKpi && (
          <div className="px-5 py-2.5 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              تمرکز فعلی: {focusedKpi.title} ({toFaDigits(focusedKpi.formatted_value)})
            </span>
            <button
              onClick={onClearFocus}
              className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              حذف فیلتر
            </button>
          </div>
        )}

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.length === 0 && !loading && (
            <div className="py-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/12 text-amber-500 flex items-center justify-center mx-auto">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="font-extrabold text-sm text-slate-800 dark:text-slate-100">
                  بدون نیاز به پرامپت‌نویسی پیچیده سؤال بپرسید
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  یکی از پرسش‌های آماده زیر را بزنید یا دکمه میکروفون فارسی را فشار دهید:
                </p>
              </div>
              <div className="space-y-2 text-right">
                {QUICK_PROMPTS.map((q, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleAsk(q)}
                    className="w-full text-right px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-amber-500/10 border border-slate-200 dark:border-slate-800 hover:border-amber-400/50 text-xs font-medium text-slate-700 dark:text-slate-200 transition cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => {
            const isUser = m.role === 'user'
            const keyNumbers = m.key_numbers || m.metadata?.key_numbers || []
            const evidenceBadges = m.evidence_badges || m.metadata?.evidence_badges || []
            const proposedAction = m.proposed_action || m.metadata?.proposed_action || null
            const isMasked = Boolean(m.privacy_masked ?? m.metadata?.privacy_masked)
            return (
              <div key={m.id} className={`flex ${isUser ? 'justify-start' : 'justify-end'}`}>
                <div
                  className={`max-w-[92%] rounded-2xl p-3.5 space-y-3 text-xs sm:text-sm leading-7 ${
                    isUser
                      ? 'bg-amber-400/15 border border-amber-400/35 text-slate-900 dark:text-amber-50'
                      : 'bg-slate-50 dark:bg-slate-950/85 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <div className="markdown-body">
                    <ReactMarkdown>{m.content || m.answer || ''}</ReactMarkdown>
                  </div>

                  {/* Key Numbers Cards */}
                  {!isUser && keyNumbers.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {keyNumbers.map((kn, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-2"
                        >
                          <div className="text-[10px] text-slate-500">{kn.label}</div>
                          <div className="text-xs font-extrabold text-slate-900 dark:text-amber-300 tabular-nums mt-0.5">
                            {toFaDigits(kn.value)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Evidence Badges + Privacy tag */}
                  {!isUser && (evidenceBadges.length > 0 || isMasked) && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {evidenceBadges.map((eb, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          {eb}
                        </span>
                      ))}
                      {isMasked && (
                        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                          <ShieldCheck className="w-3 h-3" />
                          سپر حریم خصوصی اعمال شد
                        </span>
                      )}
                    </div>
                  )}

                  {/* Proposed Action CTA */}
                  {!isUser && proposedAction && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">
                        پیشنهاد: {proposedAction.title}
                      </span>
                      <button
                        onClick={() => handleAddAction(m.id, proposedAction)}
                        disabled={addedIds[m.id]}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1 shrink-0 transition cursor-pointer ${
                          addedIds[m.id]
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        }`}
                      >
                        {addedIds[m.id] ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            ثبت شد
                          </>
                        ) : (
                          <>
                            <PlusCircle className="w-3.5 h-3.5" />
                            افزودن به اقدامات
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}

          {loading && (
            <div className="flex justify-end">
              <div className="rounded-2xl bg-slate-100 dark:bg-slate-800 px-4 py-3 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                در حال تحلیل اعداد قطعی و استخراج پاسخ...
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Contextual Chips when chat has history */}
        {messages.length > 0 && (
          <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800/70 flex gap-1.5 overflow-x-auto">
            {QUICK_PROMPTS.map((q, idx) => (
              <button
                key={idx}
                onClick={() => handleAsk(q)}
                className="shrink-0 text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-amber-400/20 text-slate-600 dark:text-slate-300 transition cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {/* Composer with Persian Voice Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleAsk()
          }}
          className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={handleToggleVoice}
            title={listening ? 'توقف ضبط صدا' : 'ورودی صوتی فارسی (fa-IR)'}
            className={`p-2.5 rounded-xl border transition cursor-pointer shrink-0 ${
              listening
                ? 'bg-rose-500 text-white border-rose-500 animate-pulse'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-400'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={listening ? 'در حال گوش دادن به صدای فارسی شما...' : 'سؤال مدیریتی خود را بنویسید...'}
            className="flex-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-amber-400"
          />

          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            ارسال
          </button>
        </form>
      </aside>
    </div>
  )
}
