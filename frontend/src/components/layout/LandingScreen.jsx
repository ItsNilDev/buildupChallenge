import React, { useMemo, useState } from 'react'
import {
  ArrowLeft,
  Bell,
  Bot,
  CheckSquare,
  CreditCard,
  FileSpreadsheet,
  LayoutGrid,
  LineChart,
  Lock,
  MapPin,
  Package,
  ShieldCheck,
} from 'lucide-react'
import { formatPercentFa, formatShortToman, toFaDigits } from '../../utils/format'

const FALLBACK_BARS = [
  { label: 'شنبه', value: 21_400_000 },
  { label: 'یک‌شنبه', value: 24_800_000 },
  { label: 'دوشنبه', value: 23_100_000 },
  { label: 'سه‌شنبه', value: 26_500_000 },
  { label: 'چهارشنبه', value: 29_200_000 },
  { label: 'پنج‌شنبه', value: 25_600_000 },
  { label: 'امروز', value: 33_400_000 },
]

const PREVIEW_NAV = [
  { id: 'overview', label: 'داشبورد', icon: LayoutGrid },
  { id: 'finance', label: 'مالی و چک‌ها', icon: CreditCard },
  { id: 'inventory', label: 'انبار و فروش', icon: Package },
  { id: 'shipments', label: 'مرسولات ایران', icon: MapPin },
  { id: 'messages', label: 'پیام‌ها', icon: Bell },
  { id: 'actions', label: 'اقدامات', icon: CheckSquare },
  { id: 'analytics', label: 'تحلیل و گزارش', icon: LineChart },
]

const MODULE_TABS = [
  {
    id: 'finance',
    targetTab: 'finance',
    label: 'مالی و دفتر چک‌ها',
    icon: CreditCard,
    title: 'کنترل لحظه‌ای نقدینگی، چک‌های پیش‌رو و مطالبات معوق',
    description:
      'تراز بانکی را در کنار چک‌های پرداختنی و دریافتنی ۷ روز آینده می‌بینید، پیش از سررسید از کسری نقدینگی مطلع می‌شوید و اثر تغییر تخفیف یا هزینه را در شبیه‌ساز بررسی می‌کنید.',
    bullets: [
      'مقایسه مستقیم مانده بانک با تعهدات چک‌های هفته جاری',
      'پایش فاکتورهای سررسیدگذشته با ثبت تسویه در همان جدول',
      'شبیه‌ساز سناریو برای برآورد حاشیه سود و جریان نقدی ۳۰ روزه',
    ],
  },
  {
    id: 'shipments',
    targetTab: 'shipments',
    label: 'مرسولات ۳۱ استان',
    icon: MapPin,
    title: 'نقشه عملیاتی ارسال‌های سراسر کشور و ردیابی گلوگاه‌ها',
    description:
      'وضعیت مرسولات در تمام ۳۱ استان ایران روی نقشه تعاملی دیده می‌شود؛ تأخیر شرکت‌های حمل، خطاهای کدپستی و برگشتی‌ها تفکیک می‌شوند تا پیگیری دقیق انجام شود.',
    bullets: [
      'تفکیک وضعیت استان‌ها بر اساس مرسولات به‌موقع، دارای تأخیر یا مشکل‌دار',
      'تشخیص خودکار گلوگاه شرکت‌های ارسال مثل تیپاکس و پست',
      'ثبت، ویرایش جزئیات بار و تأیید تحویل در یک جریان ساده',
    ],
  },
  {
    id: 'inventory',
    targetTab: 'inventory',
    label: 'انبار، فروش و پیام‌ها',
    icon: Package,
    title: 'اتصال افت فروش و کمبود موجودی به گزارش‌های روزانه تیم',
    description:
      'کالاهای در خطر اتمام موجودی و افزایش مرجوعی را در کنار پیام‌های پراکنده تیم فنی، انبار و فروش می‌بینید تا ریشه واقعی تغییر شاخص‌ها مشخص شود.',
    bullets: [
      'پایش روزهای پوشش موجودی و اصلاح سریع موجودی هر کالا',
      'تطبیق متن گزارش‌های تیم با افت یا جهش شاخص‌های کلیدی',
      'تبدیل مستقیم هشدار به کارت اقدام با مسئول و پیش‌نویس پیام ۳ لحنه',
    ],
  },
  {
    id: 'analyst',
    targetTab: 'privacy',
    label: 'تحلیلگر و حریم خصوصی',
    icon: ShieldCheck,
    title: 'پاسخ مبتنی بر اعداد واقعی، گزارش چاپی و سپر حریم خصوصی',
    description:
      'محاسبات شاخص‌ها با کد قطعی انجام می‌شود؛ پیش از ارسال متن به مدل هوش مصنوعی، نام سازمان، افراد و شماره‌ها ناشناس می‌شوند و خروجی‌ها در قالب گزارش مدیریتی آماده چاپ می‌شوند.',
    bullets: [
      'سپر حریم خصوصی با پیش‌نمایش زنده داده‌های ناشناس‌شده پیش از ارسال',
      'دروازه پاک‌سازی فایل‌های اکسل و CSV فارسی با ارقام فارسی و ریال/تومان',
      'گزارش مدیریتی آماده چاپ A4 و عملکرد پایدار در حالت آفلاین و آنلاین',
    ],
  },
]

const WORKFLOW_STEPS = [
  {
    num: '۰۱',
    title: 'ورود داده یا بارگذاری اکسل فارسی',
    description:
      'فاکتورها، چک‌ها، مرسولات یا فایل CSV و اکسل خود را وارد می‌کنید؛ پاک‌سازی ارقام فارسی و نگاشت ستون‌ها به‌صورت خودکار انجام می‌شود.',
    icon: FileSpreadsheet,
  },
  {
    num: '۰۲',
    title: 'پایش ناهنجاری و کشف علت واقعی',
    description:
      'موتور تحلیلی با در نظر گرفتن پنجشنبه و جمعه ایران، افت فروش، کسری نقدینگی یا تأخیر ارسال را شناسایی کرده و با پیام‌های تیم تطبیق می‌دهد.',
    icon: LineChart,
  },
  {
    num: '۰۳',
    title: 'اقدام اولویت‌دار و پیام آماده پیگیری',
    description:
      'به‌جای گزارش خام، فهرست کارهای فوری با مسئول مشخص، اثر مالی و متن آماده پیگیری در سه لحن رسمی، دوستانه و قاطع تحویل می‌گیرید.',
    icon: CheckSquare,
  },
]

function BrandMark() {
  return (
    <div className="w-8 h-8 rounded-lg bg-[#0f172a] border border-slate-800 text-white flex items-center justify-center shrink-0">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
        <path
          d="M4 17L9 10L13.5 14L19.5 6.5"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="19.5" cy="6.5" r="2.2" fill="#2563eb" />
      </svg>
    </div>
  )
}

function ModulePreviewPanel({ moduleId }) {
  if (moduleId === 'finance') {
    const rows = [
      { id: 'CF-002', party: 'پخش قطعات رایانه‌گستر', due: '۳ روز دیگر', amount: '۱۸۰ میلیون تومان', status: 'فوری', dot: 'bg-red-600' },
      { id: 'CF-004', party: 'بازرگانی دیجیتال پارس', due: '۶ روز دیگر', amount: '۶۵ میلیون تومان', status: 'در پیش', dot: 'bg-amber-600' },
      { id: 'INV-1079', party: 'فروشگاه تکنومدیا', due: 'معوقه', amount: '۴۲ میلیون تومان', status: 'پیگیری', dot: 'bg-amber-600' },
    ]
    return (
      <div className="rounded-xl bg-[#f8fafc] border border-slate-200/90 p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-white border border-slate-200/80 p-3.5">
            <div className="text-[12px] text-slate-500">مانده فعلی بانک</div>
            <div className="text-[20px] font-semibold text-slate-900 tabular-nums mt-1">
              ۱۲۰ میلیون تومان
            </div>
          </div>
          <div className="rounded-lg bg-white border border-slate-200/80 p-3.5">
            <div className="text-[12px] text-slate-500">چک‌های ۷ روز آینده</div>
            <div className="text-[20px] font-semibold text-slate-900 tabular-nums mt-1">
              ۱۸۰ میلیون تومان
            </div>
            <div className="text-[12px] text-red-700 mt-0.5 tabular-nums">کسری ۶۰ میلیون تومان</div>
          </div>
        </div>
        <div className="rounded-lg bg-white border border-slate-200/80 divide-y divide-slate-100">
          {rows.map((row) => (
            <div key={row.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-[13px]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${row.dot}`} />
                <span className="text-slate-900 font-medium truncate">{row.party}</span>
              </div>
              <div className="flex items-center gap-3 shrink-0 tabular-nums">
                <span className="text-[12px] text-slate-500 hidden sm:inline">{row.due}</span>
                <span className="text-slate-900 font-medium">{row.amount}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (moduleId === 'shipments') {
    const routes = [
      { province: 'خوزستان · اهواز', carrier: 'تیپاکس', detail: 'توقف در هاب جنوب', count: '۳ مرسوله', dot: 'bg-red-600' },
      { province: 'آذربایجان شرقی · تبریز', carrier: 'پست پیشتاز', detail: 'نقص کدپستی گیرنده', count: '۲ مرسوله', dot: 'bg-amber-600' },
      { province: 'اصفهان و خراسان رضوی', carrier: 'باربری و تیپاکس', detail: 'تحویل مطابق زمان‌بندی', count: '۱۴ مرسوله', dot: 'bg-emerald-600' },
    ]
    return (
      <div className="rounded-xl bg-[#f8fafc] border border-slate-200/90 p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
          <div>
            <div className="text-[12px] text-slate-500">پوشش لجستیک کشوری</div>
            <div className="text-[15px] font-semibold text-slate-900 mt-0.5 tabular-nums">
              پایش ۳۱ استان ایران در نمای واحد
            </div>
          </div>
          <div className="text-[13px] text-slate-600 tabular-nums">تحویل به‌موقع ۸۴٪</div>
        </div>
        <div className="space-y-2.5">
          {routes.map((r) => (
            <div
              key={r.province}
              className="rounded-lg bg-white border border-slate-200/80 px-3.5 py-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${r.dot}`} />
                  <span className="text-[13.5px] font-medium text-slate-900 truncate">{r.province}</span>
                </div>
                <div className="text-[12.5px] text-slate-500 mt-0.5 pe-4">
                  {r.carrier} · {r.detail}
                </div>
              </div>
              <span className="text-[13px] font-medium text-slate-700 tabular-nums shrink-0">{r.count}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (moduleId === 'inventory') {
    const items = [
      { name: 'پاوربانک ۲۰۰۰۰ فست‌شارژ', stock: '۴ عدد', cover: '۲ روز پوشش', pct: 18, bar: 'bg-red-600' },
      { name: 'هدفون بی‌سیم X-Pro', stock: '۹ عدد', cover: 'نرخ مرجوعی بالا', pct: 34, bar: 'bg-amber-600' },
      { name: 'شارژر دیواری ۶۵ وات GaN', stock: '۳۲ عدد', cover: '۱۴ روز پوشش', pct: 76, bar: 'bg-[#2563eb]' },
    ]
    return (
      <div className="rounded-xl bg-[#f8fafc] border border-slate-200/90 p-5 space-y-3.5">
        <div className="rounded-lg bg-white border border-slate-200/80 p-3.5 space-y-3">
          {items.map((item) => (
            <div key={item.name} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="font-medium text-slate-900 truncate">{item.name}</span>
                <span className="text-slate-600 tabular-nums shrink-0">
                  {item.stock} · {item.cover}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div className={`h-full rounded-full ${item.bar}`} style={{ width: `${item.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-lg bg-white border border-slate-200/80 px-3.5 py-2.5 text-[12.5px] text-slate-600 leading-6">
          <span className="font-medium text-slate-900">تطبیق با پیام انبار: </span>
          گزارش تأخیر تأمین‌کننده پاوربانک مستقیماً به هشدار اتمام موجودی متصل شده است
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-xl bg-[#f8fafc] border border-slate-200/90 p-5 space-y-3.5">
      <div className="rounded-lg bg-white border border-slate-200/80 p-3.5 space-y-2">
        <div className="flex items-center justify-between text-[12px] text-slate-500">
          <span>متن خام داخلی</span>
          <Lock className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.6} />
        </div>
        <p className="text-[13px] text-slate-600 leading-6">
          مسئول پیگیری: امیر کریمی (<bdi dir="ltr" className="tabular-nums">09123456789</bdi>) در مجموعه فروشگاهی
        </p>
      </div>
      <div className="rounded-lg bg-[#0f172a] text-slate-200 p-3.5 space-y-2">
        <div className="flex items-center justify-between text-[12px] text-slate-400">
          <span>خروجی ناشناس‌شده پیش از ارسال به مدل</span>
          <span className="inline-flex items-center gap-1.5 text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            سپر فعال
          </span>
        </div>
        <p className="text-[13px] text-slate-100 leading-6">
          مسئول پیگیری: <bdi dir="ltr" className="text-blue-300">[MEMBER_1]</bdi> (
          <bdi dir="ltr" className="text-blue-300">[PHONE_1]</bdi>) در <bdi dir="ltr" className="text-blue-300">[ORG_1]</bdi>
        </p>
      </div>
    </div>
  )
}

export default function LandingScreen({ onEnter, opsData, reportDateJalali }) {
  const [activeModuleId, setActiveModuleId] = useState('finance')

  const preview = useMemo(() => {
    const kpis = opsData?.kpis || {}
    const shipSum = opsData?.shipments?.summary || {}
    const rawDaily = opsData?.charts?.daily_sales || []

    const weekSales = Number(kpis.week_sales || 184_000_000)
    const salesChange = Number(kpis.sales_change_pct ?? 12.4)
    const bankBalance = Number(kpis.bank_balance || 120_000_000)
    const checks7d = Number(kpis.upcoming_checks_7d || 180_000_000)
    const cashGap = bankBalance - checks7d
    const shipIssues =
      opsData?.shipments?.summary
        ? Number(shipSum.delayed || 0) + Number(shipSum.issue || 0) + Number(shipSum.returned || 0)
        : 5

    const bars =
      rawDaily.length >= 4
        ? rawDaily.slice(-7).map((d, idx, arr) => {
            const rawDate = String(d.date || '')
            const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
              ? toFaDigits(rawDate.slice(5))
              : toFaDigits(rawDate)
            return {
              label: idx === arr.length - 1 ? 'امروز' : cleanDate,
              value: Number(d.sales || d.revenue || d.value || 0),
            }
          })
        : FALLBACK_BARS

    const maxVal = Math.max(...bars.map((b) => b.value), 1)

    const liveActions = (opsData?.actions || [])
      .filter((a) => a.status !== 'done')
      .slice(0, 3)
      .map((a) => ({
        id: a.id,
        title: a.title,
        meta: a.owner || a.category || 'اولویت امروز',
        dot: a.priority === 'P0' ? 'bg-red-600' : a.priority === 'P1' ? 'bg-amber-600' : 'bg-[#2563eb]',
        targetTab: 'actions',
      }))

    const priorities =
      liveActions.length > 0
        ? liveActions
        : [
            { id: 'p1', title: 'پوشش کسری ۶۰ میلیونی چک هفته جاری', meta: 'مالی و چک‌ها', dot: 'bg-red-600', targetTab: 'finance' },
            { id: 'p2', title: 'پیگیری ۵ مرسوله دارای تأخیر اهواز و تبریز', meta: 'مرسولات ایران', dot: 'bg-amber-600', targetTab: 'shipments' },
            { id: 'p3', title: 'شارژ اضطراری کالاهای زیر آستانه موجودی', meta: 'انبار و فروش', dot: 'bg-[#2563eb]', targetTab: 'inventory' },
          ]

    return {
      businessName: opsData?.business_name || 'فروشگاه و پخش لوازم دیجیتال آوا',
      dateLabel: toFaDigits(reportDateJalali || opsData?.report_date_jalali || '۱۰ دی ۱۴۰۵'),
      weekSalesText: `${formatShortToman(weekSales)} تومان`,
      salesChangeText: formatPercentFa(salesChange, true),
      salesPositive: salesChange >= 0,
      checksText: `${formatShortToman(checks7d)} تومان`,
      cashGapText:
        cashGap < 0
          ? `کسری ${formatShortToman(Math.abs(cashGap))} تومان`
          : `مازاد ${formatShortToman(cashGap)} تومان`,
      cashNegative: cashGap < 0,
      shipIssuesText: `${toFaDigits(shipIssues)} مرسوله`,
      bars,
      maxVal,
      priorities,
    }
  }, [opsData, reportDateJalali])

  const activeModule = MODULE_TABS.find((m) => m.id === activeModuleId) || MODULE_TABS[0]

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-900 flex flex-col">
      {/* Quiet Top Navigation */}
      <header className="sticky top-0 z-30 h-16 bg-[#f4f6f9]/95 backdrop-blur-sm border-b border-slate-200/80">
        <div className="max-w-[1280px] h-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark />
            <div className="min-w-0">
              <div className="text-[16px] font-semibold text-slate-900 leading-none">مدیر‌یار</div>
              <div className="text-[12px] text-slate-500 mt-1 hidden sm:block">
                دستیار عملیاتی مدیر کسب‌وکار
              </div>
            </div>
          </div>

          <nav aria-label="بخش‌های صفحه معرفی" className="hidden md:flex items-center gap-7 text-[14px] text-slate-600">
            <a href="#modules" className="hover:text-slate-900 transition-colors duration-150">
              قابلیت‌ها
            </a>
            <a href="#workflow" className="hover:text-slate-900 transition-colors duration-150">
              گردش کار روزانه
            </a>
            <a href="#privacy" className="hover:text-slate-900 transition-colors duration-150">
              امنیت و حریم خصوصی
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onEnter('overview')}
            className="h-9 px-4 rounded-lg bg-[#0f172a] hover:bg-slate-800 active:scale-[0.98] text-white text-[13px] font-medium inline-flex items-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-[background-color,transform] duration-150 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb]"
          >
            <span>ورود به داشبورد</span>
            <ArrowLeft className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero — Asymmetric Split with Live Product Window */}
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center landing-enter">
            {/* Copy Column (Inline-Start / Right in RTL) */}
            <div className="lg:col-span-5 space-y-6 text-start">
              <div className="inline-flex items-center gap-2 text-[13px] text-slate-600">
                <span className="w-2 h-2 rounded-full bg-[#2563eb] shrink-0" />
                <span>میز کار یکپارچه مدیران کسب‌وکار ایرانی</span>
              </div>

              <h1 className="text-[30px] sm:text-[38px] lg:text-[40px] font-semibold text-slate-900 leading-[1.35]">
                تصویر شفاف فروش، نقدینگی و مرسولات در یک میز کار
              </h1>

              <p className="text-[15.5px] sm:text-[16.5px] text-slate-600 leading-[1.8] max-w-xl">
                مدیر‌یار اعداد فروش، دفتر چک‌ها، وضعیت انبار، ارسال‌های ۳۱ استان و پیام‌های پراکنده تیم را کنار هم قرار می‌دهد، علت افت‌ها را مشخص می‌کند و اقدام اولویت‌دار تحویل می‌دهد.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onEnter('overview')}
                  className="h-11 px-5 rounded-lg bg-[#0f172a] hover:bg-slate-800 active:scale-[0.98] text-white text-[14.5px] font-medium inline-flex items-center gap-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb]"
                >
                  <span>ورود به محیط اصلی</span>
                  <ArrowLeft className="w-4 h-4" strokeWidth={1.6} />
                </button>

                <a
                  href="#modules"
                  className="h-11 px-5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-800 text-[14.5px] font-medium inline-flex items-center justify-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb]"
                >
                  مشاهده بخش‌ها
                </a>
              </div>

              <p className="text-[13px] text-slate-500 pt-1">
                بدون نیاز به ثبت‌نام · محیط دمو با داده‌های عملیاتی زنده آماده بررسی است
              </p>
            </div>

            {/* Product Preview Window (Inline-End / Left in RTL) */}
            <div className="lg:col-span-7">
              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-[0_8px_24px_rgba(15,23,42,0.06)] overflow-hidden">
                {/* Window Chrome Bar */}
                <div className="h-11 px-4 bg-[#f8fafc] border-b border-slate-200/80 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-[#2563eb] shrink-0" />
                    <span className="text-[12.5px] font-medium text-slate-700 truncate">
                      {preview.businessName}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[12px] text-slate-500 tabular-nums">{preview.dateLabel}</span>
                    <button
                      type="button"
                      onClick={() => onEnter('overview')}
                      className="text-[12px] font-medium text-[#2563eb] hover:text-[#1d4ed8] transition-colors cursor-pointer"
                    >
                      باز کردن کامل
                    </button>
                  </div>
                </div>

                {/* Inner App Shell Mirroring the Real Product */}
                <div className="flex bg-[#f4f6f9]">
                  {/* Mini Deep-Navy Sidebar (hidden on very narrow mobile so content stays crisp) */}
                  <div className="hidden sm:flex flex-col w-[148px] shrink-0 bg-[#0f172a] text-slate-300 p-3 border-e border-slate-800">
                    <div className="flex items-center gap-2 px-2 py-1.5 mb-3">
                      <span className="w-2 h-2 rounded-full bg-[#2563eb]" />
                      <span className="text-[12.5px] font-semibold text-white">مدیر‌یار</span>
                    </div>
                    <div className="space-y-1 flex-1">
                      {PREVIEW_NAV.map((item, idx) => {
                        const Icon = item.icon
                        const active = idx === 0
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onEnter(item.id)}
                            className={`relative w-full h-8 px-2.5 rounded-md flex items-center gap-2 text-[12px] text-start transition-colors cursor-pointer ${
                              active
                                ? 'bg-white/10 text-white font-medium'
                                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                            }`}
                          >
                            {active && (
                              <span
                                aria-hidden="true"
                                className="absolute inset-y-1.5 start-0 w-[2px] rounded-full bg-[#2563eb]"
                              />
                            )}
                            <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
                            <span className="truncate">{item.label}</span>
                          </button>
                        )
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => onEnter('overview')}
                      className="mt-3 pt-2.5 border-t border-white/10 px-2 flex items-center gap-2 text-[11.5px] text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5 shrink-0 text-slate-400" strokeWidth={1.6} />
                      <span className="truncate">تحلیلگر هوشمند</span>
                    </button>
                  </div>

                  {/* Preview Canvas */}
                  <div className="flex-1 p-4 space-y-4 min-w-0">
                    {/* 3 Clean Stat Cards (Numbers only, no decorative icons/sparklines) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-xl bg-white border border-slate-200/80 p-3.5">
                        <div className="text-[12px] text-slate-500">فروش ۷ روز اخیر</div>
                        <div className="text-[17px] font-semibold text-slate-900 tabular-nums mt-1">
                          {preview.weekSalesText}
                        </div>
                        <div className="text-[11.5px] mt-1 flex items-center gap-1 whitespace-nowrap">
                          <bdi
                            dir="ltr"
                            className={`font-medium tabular-nums ${
                              preview.salesPositive ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {preview.salesChangeText}
                          </bdi>
                          <span className="text-slate-500">از هفته قبل</span>
                        </div>
                      </div>

                      <div className="rounded-xl bg-white border border-slate-200/80 p-3.5">
                        <div className="text-[12px] text-slate-500">چک‌های ۷ روز آینده</div>
                        <div className="text-[17px] font-semibold text-slate-900 tabular-nums mt-1">
                          {preview.checksText}
                        </div>
                        <div
                          className={`text-[12px] mt-1 tabular-nums ${
                            preview.cashNegative ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {preview.cashGapText}
                        </div>
                      </div>

                      <div className="rounded-xl bg-white border border-slate-200/80 p-3.5">
                        <div className="text-[12px] text-slate-500">مرسولات نیازمند پیگیری</div>
                        <div className="text-[17px] font-semibold text-slate-900 tabular-nums mt-1">
                          {preview.shipIssuesText}
                        </div>
                        <div className="text-[12px] text-slate-500 mt-1">تأخیر یا خطای ارسال</div>
                      </div>
                    </div>

                    {/* Asymmetric Main Chart + Priority List */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      {/* 7-Day Sales Bar Chart (One Accent Bar for Today) */}
                      <div className="md:col-span-7 rounded-xl bg-white border border-slate-200/80 p-4 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span className="text-[13px] font-medium text-slate-900">روند فروش ۷ روز اخیر</span>
                          <span className="text-[11.5px] text-slate-500">میلیون تومان</span>
                        </div>
                        <div className="h-44 flex items-end gap-2 pt-3 border-b border-slate-100 pb-2">
                          {preview.bars.map((bar, i) => {
                            const isLatest = i === preview.bars.length - 1
                            const heightPct = Math.max(18, Math.round((bar.value / preview.maxVal) * 100))
                            return (
                              <div key={`${bar.label}-${i}`} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                                <div
                                  className={`w-full max-w-[28px] rounded-t-md ${
                                    isLatest ? 'bg-[#2563eb]' : 'bg-slate-200'
                                  }`}
                                  style={{ height: `${heightPct}%` }}
                                  title={`${bar.label}: ${formatShortToman(bar.value)} تومان`}
                                />
                              </div>
                            )
                          })}
                        </div>
                        <div className="flex items-center gap-2 pt-2">
                          {preview.bars.map((bar, i) => (
                            <span
                              key={`lbl-${bar.label}-${i}`}
                              className={`flex-1 text-center text-[11px] tabular-nums truncate ${
                                i === preview.bars.length - 1
                                  ? 'text-slate-900 font-medium'
                                  : 'text-slate-500'
                              }`}
                            >
                              {bar.label}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Ranked Action Queue Preview */}
                      <div className="md:col-span-5 rounded-xl bg-white border border-slate-200/80 p-4 flex flex-col">
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span className="text-[13px] font-medium text-slate-900">اولویت‌های امروز</span>
                          <span className="text-[11.5px] text-slate-500 tabular-nums">
                            {toFaDigits(preview.priorities.length)} مورد
                          </span>
                        </div>
                        <div className="space-y-2 flex-1">
                          {preview.priorities.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => onEnter(item.targetTab)}
                              className="w-full text-start rounded-lg bg-[#f8fafc] hover:bg-slate-100 border border-slate-200/70 px-3 py-2.5 transition-colors duration-150 cursor-pointer"
                            >
                              <div className="flex items-start gap-2">
                                <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${item.dot}`} />
                                <div className="min-w-0">
                                  <div className="text-[12.5px] font-medium text-slate-900 leading-5 line-clamp-2">
                                    {item.title}
                                  </div>
                                  <div className="text-[11.5px] text-slate-500 mt-0.5">{item.meta}</div>
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2 — Tabbed Product Modules (VibeUI ft-4) */}
        <section id="modules" className="border-t border-slate-200/80 bg-white">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-[24px] sm:text-[30px] font-semibold text-slate-900 leading-[1.35]">
                همه بخش‌های حیاتی کسب‌وکار در یک ساختار یکپارچه
              </h2>
              <p className="text-[15px] text-slate-600 leading-[1.8]">
                هر بخش را انتخاب کنید تا ببینید داده‌ها، هشدارها و تصمیم‌های اجرایی چگونه کنار هم چیده می‌شوند.
              </p>
            </div>

            {/* Horizontal Tab Selector */}
            <div
              role="tablist"
              aria-label="ماژول‌های مدیر‌یار"
              className="flex flex-wrap gap-2 border-b border-slate-200/90 pb-4"
            >
              {MODULE_TABS.map((tab) => {
                const Icon = tab.icon
                const active = tab.id === activeModule.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveModuleId(tab.id)}
                    className={`h-10 px-4 rounded-lg text-[13.5px] font-medium inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb] ${
                      active
                        ? 'bg-[#0f172a] text-white'
                        : 'bg-[#f4f6f9] text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                    <span>{tab.label}</span>
                  </button>
                )
              })}
            </div>

            {/* Active Tab Detail */}
            <div className="grid lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-5">
                <h3 className="text-[20px] sm:text-[22px] font-semibold text-slate-900 leading-[1.4]">
                  {activeModule.title}
                </h3>
                <p className="text-[15px] text-slate-600 leading-[1.8]">{activeModule.description}</p>
                <ul className="space-y-2.5 text-[14.5px] text-slate-700">
                  {activeModule.bullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#2563eb] mt-2.5 shrink-0" />
                      <span className="leading-[1.7]">{bullet}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onEnter(activeModule.targetTab)}
                    className="h-10 px-4 rounded-lg bg-[#f4f6f9] hover:bg-slate-200/70 border border-slate-200/90 text-slate-900 text-[13.5px] font-medium inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer"
                  >
                    <span>ورود مستقیم به بخش «{activeModule.label}»</span>
                    <ArrowLeft className="w-4 h-4 text-slate-600" strokeWidth={1.6} />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <ModulePreviewPanel moduleId={activeModule.id} />
              </div>
            </div>
          </div>
        </section>

        {/* Section 3 — 3-Step Daily Workflow */}
        <section id="workflow" className="border-t border-slate-200/80 bg-[#f4f6f9]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-[24px] sm:text-[30px] font-semibold text-slate-900 leading-[1.35]">
                از داده خام و پیام‌های پراکنده تا اقدام اولویت‌دار
              </h2>
              <p className="text-[15px] text-slate-600 leading-[1.8]">
                روند کار روزانه در مدیر‌یار در سه گام ساده طراحی شده است تا تصمیم‌گیری صبحگاهی بدون پراکندگی انجام شود.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {WORKFLOW_STEPS.map((step) => {
                const Icon = step.icon
                return (
                  <div
                    key={step.num}
                    className="rounded-xl bg-white border border-slate-200/90 p-6 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-medium text-[#2563eb] tabular-nums">
                        گام {step.num}
                      </span>
                      <Icon className="w-[18px] h-[18px] text-slate-500" strokeWidth={1.6} />
                    </div>
                    <h3 className="text-[16.5px] font-semibold text-slate-900 leading-[1.45]">
                      {step.title}
                    </h3>
                    <p className="text-[14.5px] text-slate-600 leading-[1.8]">{step.description}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Section 4 — Privacy & Direct One-Click Entry Banner */}
        <section id="privacy" className="border-t border-slate-200/80 bg-white">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
            <div className="rounded-2xl bg-[#0f172a] text-white p-8 sm:p-10 lg:p-12 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
              <div className="space-y-3 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-[13px] text-slate-300">
                  <ShieldCheck className="w-4 h-4 text-slate-300" strokeWidth={1.6} />
                  <span>سپر حریم خصوصی داخلی و پشتیبانی از اجرای آفلاین</span>
                </div>
                <h2 className="text-[24px] sm:text-[28px] font-semibold text-white leading-[1.4]">
                  آماده بررسی محیط کامل مدیر‌یار هستید؟
                </h2>
                <p className="text-[15px] text-slate-300 leading-[1.8]">
                  با یک کلیک وارد داشبورد اصلی شوید؛ داده‌های نمونه ۳۰ روزه، نقشه مرسولات ۳۱ استان، دفتر چک‌ها و تحلیلگر هوشمند آماده آزمایش هستند.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onEnter('overview')}
                  className="h-11 px-6 rounded-lg bg-white hover:bg-slate-100 active:scale-[0.98] text-slate-900 text-[14.5px] font-medium inline-flex items-center gap-2.5 transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <span>ورود به داشبورد مدیر‌یار</span>
                  <ArrowLeft className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200/80 bg-[#f4f6f9]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-[13px] text-slate-500">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-medium text-slate-700">مدیر‌یار</span>
            <span>·</span>
            <span>پایش فروش، نقدینگی، انبار و مرسولات سراسر ایران</span>
          </div>
          <button
            type="button"
            onClick={() => onEnter('overview')}
            className="text-slate-700 hover:text-slate-900 font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <span>ورود به محیط اصلی</span>
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.6} />
          </button>
        </div>
      </footer>
    </div>
  )
}
