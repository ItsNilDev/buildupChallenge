import React, { useState } from 'react'
import {
  ArrowUpLeft,
  CheckCircle2,
  Link2,
  Loader2,
  MessageSquarePlus,
  MessageSquareText,
  PlusCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { toFaDigits } from '../../utils/format'

const SAMPLE_MESSAGES_BY_WORKSPACE = {
  kalamarket: `از دیشب ساعت ۲۳ روی درگاه اصلی پرداخت خطای متناوب ۵۰۴ داریم و حدود ۴۰ درصد پرداخت‌های سایت تایم‌اوت می‌شن.
تأمین‌کننده اصلی هندزفری Pro و پاوربانک ۲۰ هزار اعلام کرد بار جدید ۴ روز دیرتر می‌رسه و موجودی انبار زیر ۱۰ عدده.
امروز صبح ۱۹ تیکت جدید باز شده که بیشترشون مشتری‌هایی هستن که درگاه براشون باز نشده.`,
  rayapars: `۳ تا از مشتری‌های سازمانی منتظر ارسال مستندات امنیت داده از تیم فنی هستند و قراردادهای ۶۴۰ میلیونی متوقف شده.
۴ فاکتور بزرگ بالای ۳۰ روز هنوز تسویه نشده و روی نقدینگی آخر ماه فشار آورده.`,
  cafedidar: `پمپ دستگاه اسپرسو شعبه سعادت‌آباد صبح خراب شد و فقط با یک گروپ کار می‌کنیم؛ صف طولانی شده.
سفارش شیر و کیک شعبه جردن امروز زیاد اومده و ضایعات شیفت عصر بالا رفته.`,
}

export default function TeamContextCorrelator({
  workspaceId,
  teamNotes = [],
  onCorrelate,
  onCreateSuggestedAction,
}) {
  const [rawMessages, setRawMessages] = useState('')
  const [sender, setSender] = useState('گزارش روزانه تیم')
  const [channel, setChannel] = useState('تلگرام')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [addedIndices, setAddedIndices] = useState({})

  function handleInsertSample() {
    const slugKey = String(workspaceId || 'kalamarket').replace(/^ws[-_]/, '')
    const sample =
      SAMPLE_MESSAGES_BY_WORKSPACE[slugKey] || SAMPLE_MESSAGES_BY_WORKSPACE.kalamarket
    setRawMessages(sample)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!rawMessages.trim() || loading) return
    setLoading(true)
    setAddedIndices({})
    try {
      const res = await onCorrelate({
        workspace_id: workspaceId,
        sender,
        channel,
        raw_messages: rawMessages.trim(),
      })
      setResult(res)
    } finally {
      setLoading(false)
    }
  }

  async function handleAddAction(corr, idx) {
    if (!corr.suggested_action) return
    await onCreateSuggestedAction({
      ...corr.suggested_action,
      workspace_id: workspaceId,
      rationale: corr.root_cause_insight,
      evidence_badge: corr.evidence_badge,
    })
    setAddedIndices((prev) => ({ ...prev, [idx]: true }))
  }

  return (
    <div className="rounded-3xl bg-white/95 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/90 p-5 space-y-4 shadow-sm flex flex-col justify-between">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
                <Link2 className="w-4 h-4" />
              </span>
              ادغام پیام‌های پراکنده تیم با اعداد فروش
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              پیام‌های تلگرام، واتساپ یا صورت‌جلسه تیم را بچسبانید تا سیستم علت واقعی افت شاخص‌ها را کشف کند.
            </p>
          </div>
          <button
            type="button"
            onClick={handleInsertSample}
            className="text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-cyan-500/12 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25 flex items-center gap-1 transition cursor-pointer shrink-0"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            درج پیام‌های نمونه تیم
          </button>
        </div>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:border-amber-400"
            >
              <option value="تلگرام">کانال: تلگرام</option>
              <option value="واتساپ">کانال: واتساپ</option>
              <option value="بله">کانال: بله</option>
              <option value="ایتا">کانال: ایتا</option>
              <option value="صورت‌جلسه">کانال: صورت‌جلسه</option>
            </select>

            <input
              type="text"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder="فرستنده (مثلاً مدیر فنی / انباردار)"
              className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-amber-400"
            />
          </div>

          <textarea
            rows={3}
            value={rawMessages}
            onChange={(e) => setRawMessages(e.target.value)}
            placeholder="مثلاً: درگاه پرداخت از دیشب خطای ۵۰۴ می‌ده یا موجودی هندزفری زیر ۱۰ تا رسیده..."
            className="w-full rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs leading-6 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400 resize-none"
          />

          <button
            type="submit"
            disabled={!rawMessages.trim() || loading}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-l from-cyan-500 to-sky-500 hover:from-cyan-400 hover:to-sky-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            تطبیق هوشمند پیام‌های تیم با ناهنجاری‌های KPI
          </button>
        </form>

        {/* Correlation Results */}
        {result?.correlations?.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-cyan-700 dark:text-cyan-300">
                {result.summary || 'پیوندهای علّی کشف‌شده:'}
              </span>
            </div>

            {result.correlations.map((corr, idx) => (
              <div
                key={idx}
                className="rounded-2xl bg-cyan-500/8 border border-cyan-500/25 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ArrowUpLeft className="w-3.5 h-3.5 text-cyan-500" />
                    ارتباط با شاخص: {corr.kpi_title}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 tabular-nums">
                    اطمینان {toFaDigits(corr.confidence ?? 90)}٪
                  </span>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-white/70 dark:bg-slate-950/60 px-2.5 py-1.5 rounded-lg border border-slate-200/70 dark:border-slate-800">
                  «{corr.linked_message}»
                </p>

                <p className="text-xs leading-6 text-slate-800 dark:text-slate-200 font-medium">
                  {corr.root_cause_insight}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-500" />
                    {corr.evidence_badge}
                  </span>

                  {corr.suggested_action && (
                    <button
                      onClick={() => handleAddAction(corr, idx)}
                      disabled={addedIndices[idx]}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 transition cursor-pointer ${
                        addedIndices[idx]
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      }`}
                    >
                      {addedIndices[idx] ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          به صف اقدامات اضافه شد
                        </>
                      ) : (
                        <>
                          <PlusCircle className="w-3.5 h-3.5" />
                          تبدیل به اقدام اجرایی
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Team Notes feed */}
      {teamNotes?.length > 0 && (
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <MessageSquareText className="w-3.5 h-3.5" />
            آخرین پیام‌های ثبت‌شده تیم در این سناریو:
          </span>
          <div className="space-y-1.5 max-h-36 overflow-y-auto pl-1">
            {teamNotes.slice(0, 3).map((note) => (
              <div
                key={note.id}
                className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800/80 px-3 py-2 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400 mb-0.5">
                  <span className="font-bold text-slate-700 dark:text-slate-200">{note.sender}</span>
                  <span className="text-[10px]">
                    {note.channel} • {note.created_at}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-5">{note.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
