import React from 'react'
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Database,
  MessageSquareText,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingDown,
  Zap,
} from 'lucide-react'
import { toFaDigits } from '../../utils/format'

const SCENARIO_CARDS = [
  {
    id: 'kalamarket',
    title: 'فروشگاه آنلاین کالامارکت',
    tag: 'سناریوی اصلی مسابقه',
    desc: '۳ بحران واقعی کاشته‌شده: افت ۲۸٪ فروش وب‌سایت (خطای درگاه)، اتمام موجودی ۴ کالای پرفروش و صف ۱۹ تیکت پشتیبانی.',
    highlight: true,
  },
  {
    id: 'rayapars',
    title: 'شرکت نرم‌افزاری رایاپارس (B2B)',
    tag: 'فروش سازمانی',
    desc: 'پایش قیف فروش راکد، فاکتورهای معوقه ۴۶۰ میلیونی و چرخه بستن قراردادها.',
    highlight: false,
  },
  {
    id: 'cafedidar',
    title: 'کافه زنجیره‌ای دیدار (۳ شعبه)',
    tag: 'چندشعبه‌ای',
    desc: 'افت فروش شعبه سعادت‌آباد، کنترل ضایعات مواد اولیه و رضایت مشتریان.',
    highlight: false,
  },
]

const PILLARS = [
  {
    icon: Zap,
    title: 'موتور ریاضی ضدتوهم',
    desc: '۱۰۰٪ محاسبات Z-Score (آگاه از پنجشنبه/جمعه ایران) و امتیاز سلامت با کد قطعی و نشان مدرک.',
    accent: 'text-amber-500 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  {
    icon: MessageSquareText,
    title: 'ادغام اکسل + پیام‌های تیم',
    desc: 'اتصال خودکار افت اعداد فروش به پیام‌های پراکنده تلگرام و واتساپ تیم برای کشف علت واقعی.',
    accent: 'text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
  },
  {
    icon: ShieldCheck,
    title: 'سپر حریم خصوصی (PII)',
    desc: 'ناشناس‌سازی خودکار نام سازمان، پرسنل و شماره‌ها پیش از ارسال به مدل هوش مصنوعی.',
    accent: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    icon: Database,
    title: 'دروازه سلامت داده فارسی',
    desc: 'پاک‌سازی ارقام فارسی/عربی، ی/ک، ریال/تومان و نمایش شفاف نمره کیفیت داده.',
    accent: 'text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/20',
  },
]

export default function LandingScreen({ onEnter, theme, onToggleTheme }) {
  return (
    <div className="min-h-screen executive-grid-bg flex flex-col justify-between px-4 py-6 sm:px-8">
      {/* Top bar */}
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/25">
            <Activity className="w-6 h-6 stroke-[2.5]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-extrabold text-lg tracking-tight text-slate-900 dark:text-white">
                نَبضِ مدیر
              </h1>
              <span
                dir="ltr"
                className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30"
              >
                NabzModir AI
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              مرکز فرماندهی هوشمند مدیر کسب‌وکار
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border border-emerald-500/25">
            <ShieldCheck className="w-3.5 h-3.5" />
            آماده اجرای آفلاین و آنلاین (AvalAI)
          </span>
          <button
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-amber-400/60 transition cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Hero */}
      <main className="max-w-6xl w-full mx-auto my-8 space-y-8">
        <div className="rounded-3xl bg-white/90 dark:bg-slate-900/75 backdrop-blur-xl border border-slate-200 dark:border-slate-800/90 p-6 sm:p-10 shadow-xl dark:shadow-2xl dark:shadow-black/40">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                چالش ۴ BuildUp Challenge — فراتر از چت‌بات صرف
              </div>

              <h2 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold leading-[1.3] text-slate-900 dark:text-white">
                <span className="text-amber-500 dark:text-amber-400">۶۰ ثانیه</span> تا تصویر شفاف کسب‌وکار؛
                <br />
                از داده خام و پیام‌های تیم تا{' '}
                <span className="underline decoration-amber-400/70 decoration-4 underline-offset-8">
                  اقدام اولویت‌دار
                </span>
              </h2>

              <p className="text-sm sm:text-base leading-8 text-slate-600 dark:text-slate-300 max-w-2xl">
                به‌جای یک باکس چت خالی یا نمودارهای خشک توصیفی، «نَبضِ مدیر» هر صبح سلامت کسب‌وکار را با{' '}
                <strong className="text-slate-900 dark:text-white">موتور ریاضی قطعی</strong> می‌سنجد، افت
                شاخص‌ها را به پیام‌های تلگرام/واتساپ تیم وصل می‌کند و کارت اقدام آماده با پیش‌نویس پیام تحویل می‌دهد.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  onClick={() => onEnter('kalamarket')}
                  className="px-6 py-3.5 rounded-2xl bg-gradient-to-l from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-extrabold text-sm sm:text-base flex items-center gap-2.5 shadow-lg shadow-amber-500/30 transition transform hover:-translate-y-0.5 cursor-pointer"
                >
                  <Zap className="w-5 h-5 fill-slate-950" />
                  ورود ۱ کلیکی به اتاق فرمان دمو
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 px-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  بدون نیاز به ثبت‌نام · داده ۳۰ روزه شمسی آماده تست
                </div>
              </div>
            </div>

            {/* Live Executive Preview Mini-Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-inner">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    پیش‌نمایش زنده سناریوی کالامارکت
                  </span>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 tabular-nums">
                    سلامت: {toFaDigits(68)} / {toFaDigits(100)}
                  </span>
                </div>

                <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-rose-600 dark:text-rose-300">
                    <span className="flex items-center gap-1.5">
                      <TrendingDown className="w-4 h-4" />
                      بحران فروش روزانه و درگاه پرداخت
                    </span>
                    <span dir="ltr" className="tabular-nums">
                      Z: -2.75
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-6">
                    افت {toFaDigits(28)}٪ فروش وب‌سایت هم‌زمان با پیام مدیر فنی درباره خطای متناوب ۵۰۴ درگاه.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">کالای در خطر اتمام</p>
                    <p className="text-base font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                      {toFaDigits(4)} کالای پرفروش
                    </p>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">اقدام فوری آماده</p>
                    <p className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                      {toFaDigits(3)} پیام + اولویت
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Engineering Pillars */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mt-8 pt-7 border-t border-slate-200 dark:border-slate-800/80">
            {PILLARS.map((p, idx) => {
              const Icon = p.icon
              return (
                <div
                  key={idx}
                  className="rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800/80 p-4 space-y-2"
                >
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${p.accent}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">{p.title}</h3>
                  <p className="text-xs leading-6 text-slate-600 dark:text-slate-400">{p.desc}</p>
                </div>
              )
            })}
          </div>
        </div>

        {/* Quick Scenario Entry Picker */}
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">
              یا مستقیماً یکی از ۳ سناریوی واقعی ایرانی را برای شروع انتخاب کنید:
            </h3>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {SCENARIO_CARDS.map((sc) => (
              <button
                key={sc.id}
                onClick={() => onEnter(sc.id)}
                className={`text-right rounded-2xl p-5 border transition group cursor-pointer ${
                  sc.highlight
                    ? 'bg-white dark:bg-slate-900/90 border-amber-400/60 shadow-md shadow-amber-500/10 hover:border-amber-400'
                    : 'bg-white/80 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-amber-400/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                      sc.highlight
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {sc.tag}
                  </span>
                  <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-amber-500 group-hover:-translate-x-1 transition" />
                </div>
                <h4 className="font-extrabold text-sm text-slate-900 dark:text-white mb-1.5">
                  {sc.title}
                </h4>
                <p className="text-xs leading-6 text-slate-600 dark:text-slate-400">{sc.desc}</p>
              </button>
            ))}
          </div>
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto text-center text-xs text-slate-500 dark:text-slate-500 py-2">
        نَبضِ مدیر — معماری هیبریدی (موتور ریاضی قطعی Python/Pandas + لایه AI ساختاریافته + حالت آفلاین ضدتحریم)
      </footer>
    </div>
  )
}
