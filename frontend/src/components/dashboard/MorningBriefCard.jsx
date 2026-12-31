import React, { useState } from 'react'
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react'
import { copyToClipboard } from '../../utils/format'

export default function MorningBriefCard({
  brief,
  onRegenerate,
  regenerating = false,
  onNotify,
}) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    const text =
      brief?.whatsapp_text ||
      `خلاصه وضعیت مدیریار\n${brief?.headline || ''}\n\nتمرکز امروز:\n${brief?.focus_of_day || ''}`
    await copyToClipboard(text)
    setCopied(true)
    onNotify?.('خلاصه وضعیت با موفقیت کپی شد.', 'success')
    setTimeout(() => setCopied(false), 2200)
  }

  return (
    <div className="rounded-3xl bg-white/95 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-sm relative overflow-hidden">
      {/* Subtle top gold bar */}
      <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-l from-amber-400 via-orange-500 to-cyan-500" />

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-600 dark:text-amber-400">
              <Sparkles className="w-4 h-4" />
              خلاصه صبحگاهی ۱۰ ثانیه‌ای (Morning Brief)
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              {brief?.generated_by === 'AI' ? 'تولیدشده با هوش مصنوعی' : 'تحلیل قطعی هوشمند'}
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-7">
            {brief?.headline || 'در حال آماده‌سازی خلاصه وضعیت امروز...'}
          </h2>
        </div>

        {/* Actions (single clean Copy + Regenerate, no TTS) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={handleCopy}
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 hover:border-emerald-400/60 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'کپی شد!' : 'کپی خلاصه'}</span>
          </button>

          <button
            onClick={onRegenerate}
            disabled={regenerating}
            className="px-3 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            {regenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>بازتولید AI</span>
          </button>
        </div>
      </div>

      {/* Highlights & Risks 2-col */}
      <div className="grid md:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-emerald-500/8 border border-emerald-500/20 p-3.5 space-y-2">
          <h3 className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            نکات مثبت و دستاوردها
          </h3>
          <ul className="space-y-1.5 text-xs leading-6 text-slate-700 dark:text-slate-300">
            {(brief?.highlights || []).map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl bg-rose-500/8 border border-rose-500/20 p-3.5 space-y-2">
          <h3 className="text-xs font-extrabold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4" />
            ریسک‌ها و هشدارهای فوری
          </h3>
          <ul className="space-y-1.5 text-xs leading-6 text-slate-700 dark:text-slate-300">
            {(brief?.risks || []).map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-2 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Focus of Day Callout */}
      <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 flex items-start gap-3">
        <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
          <Target className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <span className="text-[11px] font-extrabold text-amber-700 dark:text-amber-300">
            تمرکز اصلی امروز مدیر:
          </span>
          <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 leading-6 mt-0.5">
            {brief?.focus_of_day || 'بررسی اولویت‌های پیشنهادی در صف اقدامات.'}
          </p>
        </div>
      </div>
    </div>
  )
}
