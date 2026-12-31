import React, { useState } from 'react'
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Bot,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  HelpCircle,
  Layers,
  MapPin,
  X,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  formatPercentFa,
  formatShortToman,
  formatToman,
  toFaDigits,
} from '../../utils/format'
import { useModalBehavior } from '../../utils/useModalBehavior'

const ROLE_LABELS = {
  ceo: 'مدیرعامل',
  finance: 'مدیر مالی',
  inventory: 'مدیر انبار',
  logistics: 'لجستیک',
}

function barColor(score) {
  const s = Number(score || 0)
  if (s >= 75) return 'bg-emerald-600'
  if (s >= 55) return 'bg-amber-600'
  return 'bg-red-600'
}

function classifyBriefLine(line) {
  const text = String(line || '')
  if (/کسری|زیان|معوق|بدهکار|منفی|خطر نقدینگی|مرجوعی بالا|چک/.test(text)) {
    return { dot: 'bg-red-600', tag: 'کسری و ریسک', tagCls: 'text-red-600' }
  }
  if (/کم‌موجودی|معطل|تاخیر|اتمام|انبار|مرسوله|هشدار/.test(text)) {
    return { dot: 'bg-amber-600', tag: 'هشدار عملیات', tagCls: 'text-amber-700' }
  }
  if (/سود|فروش|مازاد|رشد|تحویل|مثبت/.test(text)) {
    return { dot: 'bg-emerald-600', tag: 'سود و فروش', tagCls: 'text-emerald-700' }
  }
  return { dot: 'bg-slate-400', tag: 'گزارش', tagCls: 'text-slate-500' }
}

export default function OverviewView({
  opsData,
  role,
  onNavigate,
  onOpenAnalyst,
}) {
  const [showMoreKpis, setShowMoreKpis] = useState(false)
  const [activeDrawer, setActiveDrawer] = useState(null) // 'brief' | 'departments' | 'priorities' | 'events' | null
  useModalBehavior(Boolean(activeDrawer), () => setActiveDrawer(null))

  if (!opsData) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-white border border-slate-200/80 animate-pulse" />
          ))}
        </div>
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 h-80 rounded-2xl bg-white border border-slate-200/80 animate-pulse" />
          <div className="lg:col-span-4 h-80 rounded-2xl bg-white border border-slate-200/80 animate-pulse" />
        </div>
      </div>
    )
  }

  const brief = opsData.morning_brief || {}
  const kpis = opsData.kpis || {}
  const health = opsData.health || {}
  const dailySales = (opsData.charts?.daily_sales || []).map((d) => ({
    ...d,
    shortDate: /^\d{4}-\d{2}-\d{2}$/.test(String(d.date || ''))
      ? toFaDigits(String(d.date).slice(5))
      : toFaDigits(d.date || ''),
  }))
  const topProblems = (opsData.messages || []).slice(0, 5)
  const eventLog = (opsData.event_log || []).slice(0, 10)

  const weekSales = Number(kpis.week_sales || 0)
  const yesterdaySales = Number(kpis.yesterday_sales || 0)
  const salesChange = Number(kpis.sales_change_pct || 0)
  const netProfit = Number(kpis.estimated_net_profit_week || 0)
  const profitMargin = weekSales > 0 ? (netProfit / weekSales) * 100 : 0
  const bankBalance = Number(kpis.bank_balance || 0)
  const checks7d = Number(kpis.upcoming_checks_7d || 0)
  const cashGap = bankBalance - checks7d
  const overdue = Number(kpis.overdue_receivables || 0)
  const returnRate = Number(kpis.return_rate_pct || 0)
  const lowStock = Number(kpis.low_stock_count || 0)
  const churnRisk = Number(kpis.churn_risk_count || 0)

  // Stripe / Mercury pattern: 4 calm primary metrics on screen; extra metrics open on click
  const primaryCards = [
    {
      label: 'فروش هفته',
      value: formatShortToman(weekSales),
      unit: 'تومان',
      meta: `دیروز ${formatShortToman(yesterdaySales)}`,
      delta: formatPercentFa(salesChange, true),
      deltaDir: 'ltr',
      deltaTone: salesChange >= 0 ? 'text-emerald-700' : 'text-red-600',
      prompt: 'روند فروش هفته و علت تغییر نسبت به هفته قبل چیست؟',
    },
    {
      label: 'سود تخمینی هفته',
      value: formatShortToman(netProfit),
      unit: 'تومان',
      meta: 'حاشیه سود',
      delta: formatPercentFa(profitMargin),
      deltaDir: 'ltr',
      deltaTone: profitMargin >= 15 ? 'text-emerald-700' : 'text-amber-700',
      prompt: 'حاشیه سود این هفته چطور است و چطور بهبود می‌یابد؟',
    },
    {
      label: 'تراز بانک و چک ۷ روزه',
      value: `${formatShortToman(bankBalance)} / ${formatShortToman(checks7d)}`,
      unit: '',
      meta: cashGap < 0 ? 'کسری نقدینگی' : 'مازاد نقدینگی',
      delta: formatShortToman(Math.abs(cashGap)),
      deltaDir: 'rtl',
      deltaTone: cashGap < 0 ? 'text-red-600' : 'text-emerald-700',
      prompt: 'چک‌های ۷ روز آینده و کسری نقدینگی چطور باید مدیریت شوند؟',
    },
    {
      label: 'مطالبات معوق',
      value: formatShortToman(overdue),
      unit: 'تومان',
      meta: 'سررسیدگذشته',
      delta: overdue > 0 ? 'نیاز به پیگیری' : 'تسویه',
      deltaDir: 'rtl',
      deltaTone: overdue > 50_000_000 ? 'text-red-600' : overdue > 0 ? 'text-amber-700' : 'text-emerald-700',
      prompt: 'کدام بدهکاران و مطالبات معوق باید امروز پیگیری شوند؟',
    },
  ]

  const extraCards = [
    {
      label: 'نرخ مرجوعی',
      value: formatPercentFa(returnRate),
      unit: '',
      meta: 'سقف استاندارد ۴٪',
      delta: returnRate >= 6 ? 'بالا' : returnRate >= 3.5 ? 'مرزی' : 'عادی',
      deltaDir: 'rtl',
      deltaTone: returnRate >= 6 ? 'text-red-600' : returnRate >= 3.5 ? 'text-amber-700' : 'text-emerald-700',
      prompt: 'چرا نرخ مرجوعی بالا رفته و کدام کالا علت اصلی است؟',
    },
    {
      label: 'کالاهای کم‌موجود',
      value: `${toFaDigits(lowStock)} کالا`,
      unit: '',
      meta: 'موجودی زیر آستانه',
      delta: lowStock > 0 ? 'شارژ فوری' : 'امن',
      deltaDir: 'rtl',
      deltaTone: lowStock >= 3 ? 'text-red-600' : lowStock >= 1 ? 'text-amber-700' : 'text-emerald-700',
      prompt: 'کدام کالاهای انبار در خطر اتمام موجودی هستند؟',
    },
    {
      label: 'مشتریان VIP در خطر ریزش',
      value: `${toFaDigits(churnRisk)} مشتری`,
      unit: '',
      meta: 'بدون خرید اخیر',
      delta: churnRisk > 0 ? 'نیاز به تماس' : 'پایدار',
      deltaDir: 'rtl',
      deltaTone: churnRisk > 2 ? 'text-amber-700' : 'text-emerald-700',
      prompt: 'کدام مشتریان VIP در خطر ریزش هستند و چه پیشنهادی برای حفظ آن‌ها دارید؟',
    },
    {
      label: 'شاخص آمادگی کل',
      value: `${toFaDigits(Math.round(Number(health.overall || 0)))} از ۱۰۰`,
      unit: '',
      meta: 'میانگین ۵ بخش',
      delta: Number(health.overall || 0) >= 75 ? 'پایدار' : Number(health.overall || 0) >= 55 ? 'نیازمند توجه' : 'بحرانی',
      deltaDir: 'rtl',
      deltaTone: Number(health.overall || 0) >= 75 ? 'text-emerald-700' : Number(health.overall || 0) >= 55 ? 'text-amber-700' : 'text-red-600',
      prompt: 'کدام یک از ۵ بخش کسب‌وکار بیشترین نیاز به مداخله فوری دارد؟',
    },
  ]

  const departments = [
    { key: 'cashflow', label: 'نقدینگی و چک‌ها', target: 'finance' },
    { key: 'inventory', label: 'موجودی انبار', target: 'inventory' },
    { key: 'sales', label: 'فروش و مرجوعی', target: 'inventory' },
    { key: 'customers', label: 'مشتریان وفادار', target: 'messages' },
    { key: 'logistics', label: 'لجستیک و ارسال', target: 'shipments' },
  ]

  const overallScore = Math.max(0, Math.min(100, Math.round(Number(health.overall || 0))))
  const statusDotCls =
    overallScore < 55 ? 'bg-red-600' : overallScore < 75 ? 'bg-amber-600' : 'bg-emerald-600'

  const renderCard = (c, idx) => (
    <div
      key={idx}
      className="rounded-xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 transition-colors flex flex-col justify-between gap-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-slate-500 truncate">{c.label}</span>
        <button
          type="button"
          onClick={() => onOpenAnalyst({ title: c.label, prompt: c.prompt })}
          title="پرسش از تحلیلگر"
          className="text-slate-400 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
        >
          <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.6} />
        </button>
      </div>

      <div className="flex items-baseline flex-wrap gap-x-1.5 leading-snug">
        <span className="text-[22px] font-semibold text-slate-900 tabular-nums">
          {c.value}
        </span>
        {c.unit ? <span className="text-[12px] font-normal text-slate-500">{c.unit}</span> : null}
      </div>

      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-[12px]">
        <span className="text-slate-500 truncate">{c.meta}</span>
        <bdi dir={c.deltaDir} className={`font-semibold tabular-nums shrink-0 ${c.deltaTone}`}>
          {c.delta}
        </bdi>
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      {/* Row 1: 4 Spacious Primary Metrics + On-Demand Toggle for Extra Metrics */}
      <section className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {primaryCards.map(renderCard)}
        </div>

        {showMoreKpis && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {extraCards.map(renderCard)}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          {/* Quick On-Demand Feature Triggers — open clean slide-overs only when manager asks */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveDrawer('brief')}
              className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.6} />
              خلاصه صبحگاهی کامل
            </button>
            <button
              type="button"
              onClick={() => setActiveDrawer('departments')}
              className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.6} />
              وضعیت ۵ بخش
            </button>
            <button
              type="button"
              onClick={() => setActiveDrawer('priorities')}
              className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <AlertCircle className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.6} />
              اولویت‌های رسیدگی
              {topProblems.length > 0 && (
                <span className="text-[11px] text-slate-500 tabular-nums">({toFaDigits(topProblems.length)})</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveDrawer('events')}
              className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.6} />
              رخدادهای اخیر
            </button>
            <button
              type="button"
              onClick={() => onNavigate('shipments')}
              className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.6} />
              نقشه ارسال ایران
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowMoreKpis((v) => !v)}
            className="h-8 px-2.5 rounded-lg text-[12px] font-medium text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            {showMoreKpis ? (
              <>
                بستن شاخص‌های تکمیلی
                <ChevronUp className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                شاخص‌های تکمیلی
                <ChevronDown className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </section>

      {/* Row 2: Calm 2-Column Executive Workspace (Main Chart + Concise Today's Brief) */}
      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        {/* Main Focal Point: 14-Day Sales & Returns Chart */}
        <article className="lg:col-span-7 xl:col-span-8 rounded-2xl bg-white border border-slate-200/80 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900">
                روند فروش و مرجوعی ۱۴ روزه
              </h2>
              <p className="text-[12px] text-slate-500 mt-0.5">
                مقایسه روزانه مبلغ فروش ثبت‌شده در برابر مرجوعی
              </p>
            </div>
            <div className="flex items-center gap-4 text-[12px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" />
                فروش
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-red-600" />
                مرجوعی
              </span>
            </div>
          </div>

          <div className="h-[320px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySales} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="shortDate" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis
                  stroke="#64748b"
                  fontSize={11}
                  width={68}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => formatShortToman(v)}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const item = payload[0].payload
                    return (
                      <div
                        dir="rtl"
                        className="rounded-lg bg-slate-900 text-white px-3 py-2 text-[12px] shadow-lg space-y-1"
                      >
                        <div className="text-slate-300 font-medium tabular-nums">
                          {toFaDigits(item.date)}
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-slate-400">فروش:</span>
                          <span className="font-semibold tabular-nums">{formatToman(item.sales)}</span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-slate-400">مرجوعی:</span>
                          <span className="font-semibold text-red-300 tabular-nums">
                            {formatToman(item.returns)}
                          </span>
                        </div>
                      </div>
                    )
                  }}
                />
                <Bar dataKey="sales" name="فروش" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                <Bar dataKey="returns" name="مرجوعی" fill="#dc2626" radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* Concise Today's Snapshot — ONLY 3 scannable lines, deep details stay in drawers */}
        <article className="lg:col-span-5 xl:col-span-4 rounded-2xl bg-white border border-slate-200/80 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotCls}`} />
                <h2 className="text-[15px] font-semibold text-slate-900">
                  تصویر سریع امروز
                </h2>
              </div>
              <span className="text-[11.5px] text-slate-500">
                نمای {ROLE_LABELS[role] || 'مدیرعامل'}
              </span>
            </div>

            <p className="text-[13.5px] font-medium text-slate-800 leading-6 pb-3 border-b border-slate-100 m-0">
              {toFaDigits(brief.headline || 'وضعیت کسب‌وکار آماده بررسی است')}
            </p>

            <ul className="divide-y divide-slate-100">
              {(brief.summary_lines || []).slice(0, 3).map((line, i) => {
                const style = classifyBriefLine(line)
                const parts = String(line || '')
                  .split(/\s*[·|]\s*/)
                  .map((p) => p.trim())
                  .filter(Boolean)
                return (
                  <li key={i} className="py-3 first:pt-0.5 last:pb-0.5 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} />
                      <span className={`text-[11.5px] font-semibold ${style.tagCls}`}>
                        {style.tag}
                      </span>
                    </div>
                    <div className="text-[12.5px] text-slate-700 leading-6 ps-3.5 tabular-nums">
                      {parts.map((part, pIdx) => (
                        <React.Fragment key={pIdx}>
                          {pIdx > 0 && <span className="mx-2 text-slate-300">|</span>}
                          <span>{toFaDigits(part)}</span>
                        </React.Fragment>
                      ))}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveDrawer('brief')}
              className="flex-1 h-9 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[12px] font-medium transition-colors cursor-pointer"
            >
              جزئیات بیشتر
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenAnalyst({
                  title: 'اولویت اول امروز',
                  prompt: 'بر اساس وضعیت امروز، مهم‌ترین اقدامی که همین الان باید انجام دهم چیست؟',
                })
              }
              className="flex-1 h-9 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" strokeWidth={1.6} />
              مشورت با تحلیلگر
            </button>
          </div>
        </article>
      </div>

      {/* On-Demand Slide-Over Drawer (opens ONLY when manager clicks a feature button) */}
      {activeDrawer && (
        <div
          className="no-print fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="جزئیات داشبورد مدیریتی"
        >
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-[1px]"
            onClick={() => setActiveDrawer(null)}
          />
          <aside className="relative z-10 w-full max-w-md bg-white border-s border-slate-200 h-full flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h3 className="text-[15px] font-semibold text-slate-900">
                {activeDrawer === 'brief' && 'خلاصه صبحگاهی کامل'}
                {activeDrawer === 'departments' && 'وضعیت ۵ بخش کلیدی'}
                {activeDrawer === 'priorities' && 'اولویت‌های رسیدگی امروز'}
                {activeDrawer === 'events' && 'رخدادها و تغییرات اخیر'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                aria-label="بستن"
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {activeDrawer === 'brief' && (
                <>
                  <p className="text-[14px] font-semibold text-slate-900 leading-7 m-0">
                    {toFaDigits(brief.headline || 'وضعیت کسب‌وکار آماده بررسی است')}
                  </p>
                  <div className="space-y-3">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-1.5">
                      <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-700">
                        <span className="w-2 h-2 rounded-full bg-emerald-600" />
                        نقطه قوت امروز
                      </div>
                      <p className="text-[13px] text-slate-700 leading-6 m-0">
                        {toFaDigits(brief.top_win || '—')}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-1.5">
                      <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-700">
                        <span className="w-2 h-2 rounded-full bg-red-600" />
                        ریسک اصلی
                      </div>
                      <p className="text-[13px] text-slate-700 leading-6 m-0">
                        {toFaDigits(brief.top_risk || '—')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDrawer(null)
                      onOpenAnalyst({
                        title: 'تحلیل خلاصه صبحگاهی',
                        prompt: 'بر اساس خلاصه صبحگاهی امروز، برنامه اجرایی ۲ ساعت آینده من چیست؟',
                      })
                    }}
                    className="w-full h-10 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Bot className="w-4 h-4" />
                    تحلیل عمیق‌تر در تحلیلگر هوشمند
                  </button>
                </>
              )}

              {activeDrawer === 'departments' && (
                <div className="space-y-5">
                  <p className="text-[12.5px] text-slate-500 m-0">
                    روی هر بخش کلیک کنید تا مستقیم وارد صفحه همان بخش شوید. مرز پایداری عملیاتی ۷۰٪ است.
                  </p>
                  <div className="space-y-4">
                    {departments.map((row) => {
                      const val = Math.max(0, Math.min(100, Math.round(Number(health[row.key] || 0))))
                      return (
                        <button
                          key={row.key}
                          type="button"
                          onClick={() => {
                            setActiveDrawer(null)
                            onNavigate(row.target)
                          }}
                          className="w-full text-start p-3 rounded-xl border border-slate-200/80 hover:border-slate-300 bg-white transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between text-[13px] mb-2">
                            <span className="font-medium text-slate-800">{row.label}</span>
                            <span className="font-semibold text-slate-900 tabular-nums">
                              {toFaDigits(val)}٪
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor(val)}`}
                              style={{ width: `${val}%` }}
                            />
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {activeDrawer === 'priorities' && (
                <div className="space-y-3">
                  <div className="divide-y divide-slate-100">
                    {topProblems.map((m) => {
                      const dotCls =
                        m.severity === 'critical'
                          ? 'bg-red-600'
                          : m.severity === 'warning'
                          ? 'bg-amber-600'
                          : 'bg-slate-400'
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setActiveDrawer(null)
                            onNavigate('messages')
                          }}
                          className="w-full text-start py-3.5 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11.5px] text-slate-500 mb-1">
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                              <span className={`w-1.5 h-1.5 rounded-full ${dotCls}`} />
                              {m.department_label}
                            </span>
                            <span className="tabular-nums">{toFaDigits(m.time)}</span>
                          </div>
                          <div className="text-[13.5px] font-medium text-slate-900 leading-snug">
                            {toFaDigits(m.title)}
                          </div>
                          <div className="text-[12px] text-slate-500 mt-1 leading-5">
                            {toFaDigits(m.suggested_fix)}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDrawer(null)
                      onNavigate('messages')
                    }}
                    className="w-full h-9 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    ورود به صندوق پیام‌ها و هشدارها
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {activeDrawer === 'events' && (
                <ul className="divide-y divide-slate-100">
                  {eventLog.map((ev, i) => (
                    <li key={i} className="py-3 flex items-start gap-3 text-[13px]">
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums shrink-0 mt-0.5">
                        <Clock className="w-3 h-3 text-slate-400" strokeWidth={1.6} />
                        {toFaDigits(ev.time)}
                      </span>
                      <span className="text-slate-700 leading-6">{toFaDigits(ev.message)}</span>
                    </li>
                  ))}
                  {eventLog.length === 0 && (
                    <li className="py-8 text-center text-[13px] text-slate-400">
                      رخدادی ثبت نشده است
                    </li>
                  )}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
