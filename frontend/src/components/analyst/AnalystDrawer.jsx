import React, { useEffect, useMemo, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  KeyRound,
  Loader2,
  Mic,
  MicOff,
  PlusCircle,
  Send,
  ShieldCheck,
  Trash2,
  Wifi,
  X,
} from 'lucide-react'
import { copyToClipboard, toFaDigits } from '../../utils/format'
import { useModalBehavior } from '../../utils/useModalBehavior'

const SAFE_MD_COMPONENTS = {
  img: () => null,
  a: ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
}

const FAST_MODELS = [
  { id: 'gpt-6.1-terra', label: 'gpt-6.1-terra (پیش‌فرض · سریع)' },
  { id: 'gpt-5.4-mini', label: 'gpt-5.4-mini (خیلی سریع)' },
  { id: 'deepseek-v4.1-flash', label: 'deepseek-v4.1-flash (فلش)' },
  { id: 'gpt-6.1-sol', label: 'gpt-6.1-sol (تحلیلی)' },
  { id: 'claude-sonnet-5-6', label: 'claude-sonnet-5-6 (دقیق)' },
]

export default function AnalystDrawer({
  open,
  workspaceId,
  contextScope = 'auto',
  contextName = '',
  overview,
  aiStatus,
  focusedKpi,
  onClearFocus,
  messages = [],
  onSendMessage,
  onClearHistory,
  onAddProposedAction,
  onActivateAi,
  onClose,
  onNotify,
}) {
  const [input, setInput] = useState('')
  const [selectedModel, setSelectedModel] = useState(aiStatus?.model || 'gpt-6.1-terra')
  const [loading, setLoading] = useState(false)
  const [listening, setListening] = useState(false)
  const [addedIds, setAddedIds] = useState({})
  const [copiedId, setCopiedId] = useState(null)
  const [showKeyBox, setShowKeyBox] = useState(false)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [baseUrlInput, setBaseUrlInput] = useState(aiStatus?.base_url || 'https://api.avalai.ir/v1')
  const [activating, setActivating] = useState(false)
  const [activateErr, setActivateErr] = useState('')
  const endRef = useRef(null)
  const recognitionRef = useRef(null)
  const lastAutoAskedRef = useRef(null)
  const queuedAutoAskRef = useRef(null)

  useModalBehavior(open, onClose)

  // Stop active voice recognition immediately when drawer closes (prevents microphone leak!)
  useEffect(() => {
    if (!open && recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // ignore
      }
      setListening(false)
    }
  }, [open])

  useEffect(() => {
    if (aiStatus?.model && FAST_MODELS.some((m) => m.id === aiStatus.model)) {
      setSelectedModel(aiStatus.model)
    }
  }, [aiStatus?.model])

  const smartQuickPrompts = useMemo(
    () => [
      'چک‌های ۷ روز آینده و تراز نقدینگی چطور است؟',
      'گلوگاه ارسال‌های اهواز و تبریز دقیقاً چیست؟',
      'کدام کالاهای انبار در خطر اتمام موجودی هستند؟',
      'چرا نرخ مرجوعی افزایش پیدا کرده است؟',
      'برنامه ضربتی ۴۸ ساعته با مسئول و زمان بده',
    ],
    []
  )

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  useEffect(() => {
    if (!open || !focusedKpi) return
    const token = `${workspaceId}:${focusedKpi.key}:${focusedKpi._triggerId || ''}`
    if (lastAutoAskedRef.current === token) return
    lastAutoAskedRef.current = token
    const customPrompt =
      focusedKpi.prompt ||
      `علت تغییر شاخص «${focusedKpi.title}» چیست و بهترین اقدام فوری کدام است؟`
    const kpiOverride = focusedKpi.kpiKey ?? focusedKpi.key ?? null
    if (loading) {
      queuedAutoAskRef.current = { prompt: customPrompt, kpiOverride }
      return
    }
    handleAsk(customPrompt, kpiOverride)
  }, [open, focusedKpi, loading])

  useEffect(() => {
    if (!loading && open && queuedAutoAskRef.current) {
      const next = queuedAutoAskRef.current
      queuedAutoAskRef.current = null
      handleAsk(next.prompt, next.kpiOverride)
    }
  }, [loading, open])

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
        kpi_key:
          kpiKeyOverride !== undefined
            ? kpiKeyOverride
            : focusedKpi?.kpiKey || focusedKpi?.key || undefined,
        model: selectedModel,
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
      onNotify?.('مرورگر شما از ورودی صوتی فارسی پشتیبانی نمی‌کند', 'warning')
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
      onNotify?.('دسترسی میکروفون برقرار نشد', 'warning')
    }
    rec.onend = () => setListening(false)
    recognitionRef.current = rec
    rec.start()
  }

  async function handleAddAction(msgId, actionObj) {
    try {
      await onAddProposedAction({ ...actionObj, workspace_id: workspaceId })
      setAddedIds((prev) => ({ ...prev, [msgId]: true }))
    } catch {
      // toast already shown by parent
    }
  }

  async function handleCopyDraft(msgId, draftText) {
    if (!draftText) return
    await copyToClipboard(draftText)
    setCopiedId(msgId)
    onNotify?.('متن پیام پیگیری کپی شد', 'success')
    setTimeout(() => setCopiedId(null), 2000)
  }

  async function handleConnectLiveAi(e) {
    e.preventDefault()
    if (!apiKeyInput.trim() || activating || !onActivateAi) return
    setActivating(true)
    setActivateErr('')
    try {
      const res = await onActivateAi({
        api_key: apiKeyInput.trim(),
        base_url: baseUrlInput.trim() || 'https://api.avalai.ir/v1',
        model: selectedModel,
        activate: true,
      })
      if (res?.ok) {
        setApiKeyInput('')
        setShowKeyBox(false)
      } else {
        setActivateErr(res?.detail || 'اتصال برقرار نشد. کلید API یا آدرس سرور را بررسی کنید.')
      }
    } catch (err) {
      setActivateErr(err.message || 'خطا در اتصال به AvalAI')
    } finally {
      setActivating(false)
    }
  }

  if (!open) return null

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="تحلیلگر هوشمند مدیریار"
    >
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <aside className="relative z-10 w-full max-w-xl bg-white border-s border-slate-200 h-full flex flex-col shadow-2xl">
        {/* Header — crisp white matching ModirYar prototype */}
        <div className="px-5 py-4 border-b border-slate-200 space-y-3 bg-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[10px] bg-[#0f172a] text-white flex items-center justify-center shrink-0">
                <Bot className="w-[18px] h-[18px]" strokeWidth={1.65} />
              </div>
              <div>
                <h3 className="font-semibold text-[15px] text-slate-900 leading-tight">
                  تحلیلگر هوشمند مدیریار
                </h3>
                <p className="text-[12px] text-slate-500 mt-0.5">
                  {contextName
                    ? `زمینه فعال: ${contextName} (${contextScope === 'ops' ? 'داده عملیاتی زنده' : 'شاخص‌های سناریو'})`
                    : 'متصل به داده‌های تاییدشده کسب‌وکار'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={onClearHistory}
                  title="پاک‌سازی تاریخچه"
                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.65} />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن"
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.65} />
              </button>
            </div>
          </div>

          {/* Model Selector Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-1.5 text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
              <Cpu className="w-3.5 h-3.5 text-blue-600" strokeWidth={1.65} />
              مدل فعال
            </span>
            <div className="flex items-center gap-2">
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                dir="ltr"
                className="bg-white border border-slate-200 rounded-md px-2 py-0.5 text-[11.5px] font-mono text-slate-800 focus:outline-none focus:border-blue-600 cursor-pointer"
              >
                {FAST_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setActivateErr('')
                  setShowKeyBox((v) => !v)
                }}
                className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  aiStatus?.mode === 'live'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                }`}
              >
                {aiStatus?.mode === 'live' ? (
                  <>
                    <Wifi className="w-3 h-3" />
                    AvalAI زنده
                  </>
                ) : (
                  <>
                    <KeyRound className="w-3 h-3" />
                    اتصال به AvalAI
                  </>
                )}
              </button>
            </div>
          </div>

          {showKeyBox && (
            <form
              onSubmit={handleConnectLiveAi}
              className="rounded-xl bg-blue-50/70 border border-blue-200 p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold text-blue-900">
                  اتصال مستقیم به هوش مصنوعی زنده (<bdi dir="ltr">AvalAI / OpenAI</bdi>)
                </span>
                <button
                  type="button"
                  onClick={() => setShowKeyBox(false)}
                  className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  بستن
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="password"
                  autoComplete="new-password"
                  dir="ltr"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="aa-... (کلید AvalAI API)"
                  className="h-8 rounded-lg bg-white border border-blue-200 px-2.5 text-[12px] text-slate-900 focus:outline-none focus:border-blue-600"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={baseUrlInput}
                  onChange={(e) => setBaseUrlInput(e.target.value)}
                  placeholder="https://api.avalai.ir/v1"
                  className="h-8 rounded-lg bg-white border border-blue-200 px-2.5 text-[12px] text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-600">
                  کلید به‌صورت امن در <bdi dir="ltr" className="font-mono">backend/.env</bdi> ذخیره می‌شود.
                </span>
                <button
                  type="submit"
                  disabled={!apiKeyInput.trim() || activating}
                  className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {activating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
                  اتصال و فعال‌سازی زنده
                </button>
              </div>
              {activateErr && (
                <div className="text-[11.5px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                  {activateErr}
                </div>
              )}
            </form>
          )}
        </div>

        {/* Focused Context Bar */}
        {focusedKpi && (
          <div className="px-5 py-2 bg-blue-50 border-b border-blue-200/80 flex items-center justify-between gap-2 text-[12.5px]">
            <span className="font-medium text-blue-800 truncate">
              تمرکز فعلی: {focusedKpi.title}
              {focusedKpi.formatted_value ? ` (${toFaDigits(focusedKpi.formatted_value)})` : ''}
            </span>
            <button
              type="button"
              onClick={onClearFocus}
              className="text-[12px] text-slate-500 hover:text-slate-900 shrink-0 cursor-pointer"
            >
              حذف فیلتر
            </button>
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#f8fafc]">
          {messages.length === 0 && !loading && (
            <div className="py-6 space-y-4">
              <div className="text-center space-y-1">
                <p className="font-semibold text-[14.5px] text-slate-900">
                  پرسش مدیریتی با استناد به اعداد زنده
                </p>
                <p className="text-[12.5px] text-slate-500">
                  یکی از پرسش‌های آماده زیر را انتخاب کنید یا سؤال خود را تایپ کنید
                </p>
              </div>
              <div className="space-y-2">
                {smartQuickPrompts.map((q, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleAsk(q, null)}
                    className="w-full text-start px-3.5 py-2.5 rounded-xl bg-white hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 text-[13px] text-slate-700 transition-colors cursor-pointer"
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
            const followUps = m.follow_up_questions || m.metadata?.follow_up_questions || []
            const isMasked = Boolean(m.privacy_masked ?? m.metadata?.privacy_masked)
            const msgModel = m.model || m.metadata?.model

            return (
              <div key={m.id} className={`flex ${isUser ? 'justify-start' : 'justify-end'}`}>
                <div
                  className={`max-w-[92%] rounded-xl p-4 space-y-3 text-[13.5px] leading-relaxed ${
                    isUser
                      ? 'bg-blue-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                  }`}
                >
                  {isUser ? (
                    <p className="m-0">{m.content}</p>
                  ) : (
                    <div className="markdown-body">
                      <ReactMarkdown components={SAFE_MD_COMPONENTS}>
                        {m.content || m.answer || ''}
                      </ReactMarkdown>
                    </div>
                  )}

                  {/* Key Numbers */}
                  {!isUser && keyNumbers.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {keyNumbers.map((kn, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2"
                        >
                          <div className="text-[11px] text-slate-500">{kn.label}</div>
                          <div className="text-[13px] font-semibold text-slate-900 tabular-nums mt-0.5">
                            {toFaDigits(kn.value)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Evidence + Privacy + Model meta */}
                  {!isUser && (evidenceBadges.length > 0 || isMasked || msgModel) && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {evidenceBadges.map((eb, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200"
                        >
                          <ShieldCheck className="w-3 h-3 text-slate-500 shrink-0" strokeWidth={1.65} />
                          <span>{String(eb || '').replace(/\s*•\s*Z-Score:[^•]*/gi, '')}</span>
                        </span>
                      ))}
                      {isMasked && (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <ShieldCheck className="w-3 h-3" strokeWidth={1.65} />
                          حریم خصوصی فعال
                        </span>
                      )}
                      {msgModel && (
                        <bdi
                          dir="ltr"
                          className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 text-slate-500"
                        >
                          {msgModel}
                        </bdi>
                      )}
                    </div>
                  )}

                  {/* Proposed Action */}
                  {!isUser && proposedAction && (
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-slate-700">
                        اقدام پیشنهادی: {proposedAction.title}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {proposedAction.draft_message && (
                          <button
                            type="button"
                            onClick={() => handleCopyDraft(m.id, proposedAction.draft_message)}
                            className="h-7 px-2.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === m.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            {copiedId === m.id ? 'کپی شد' : 'کپی متن'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAddAction(m.id, proposedAction)}
                          disabled={addedIds[m.id]}
                          className={`h-7 px-2.5 rounded-md text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                            addedIds[m.id]
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-blue-600 hover:bg-blue-700 text-white'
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
                    </div>
                  )}

                  {/* Follow-up chips */}
                  {!isUser && followUps.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {followUps.map((fq, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleAsk(fq, null)}
                          className="text-[11.5px] px-2.5 py-1 rounded-md bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-slate-600 hover:text-blue-700 transition-colors cursor-pointer"
                        >
                          {fq}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          })}

          {loading && (
            <div className="flex justify-end">
              <div className="rounded-xl bg-white border border-slate-200 px-4 py-3 text-[12.5px] text-slate-600 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                در حال تحلیل با <bdi dir="ltr" className="font-mono">{selectedModel}</bdi>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleAsk()
          }}
          className="p-3.5 border-t border-slate-200 bg-white flex items-center gap-2"
        >
          <button
            type="button"
            onClick={handleToggleVoice}
            title={listening ? 'توقف ضبط صدا' : 'ورودی صوتی فارسی'}
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              listening
                ? 'bg-red-600 text-white border-red-600'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-blue-400'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" strokeWidth={1.65} />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={listening ? 'در حال دریافت صدای فارسی...' : 'سؤال مدیریتی خود را بنویسید'}
            className="flex-1 h-9 rounded-lg bg-slate-50 border border-slate-200 px-3 text-[13px] text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-600"
          />

          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium text-[13px] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Send className="w-3.5 h-3.5 scale-x-[-1]" strokeWidth={1.7} />
            ارسال
          </button>
        </form>
      </aside>
    </div>
  )
}
