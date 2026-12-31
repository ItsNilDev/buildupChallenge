import React from 'react'
import {
  Activity,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Database,
  FileBarChart2,
  LayoutDashboard,
  LineChart,
  ShieldCheck,
  SlidersHorizontal,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { toFaDigits } from '../../utils/format'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'مرکز فرماندهی', sub: 'نمای ۶۰ ثانیه‌ای', icon: LayoutDashboard },
  { id: 'metrics', label: 'پایش شاخص‌ها', sub: 'ناهنجاری و علت‌یابی', icon: LineChart },
  { id: 'actions', label: 'صف اقدامات هوشمند', sub: 'اولویت و پیام آماده', icon: CheckSquare },
  { id: 'simulator', label: 'شبیه‌ساز What-If', sub: 'تحلیل بحران و سود', icon: SlidersHorizontal },
  { id: 'reports', label: 'گزارش مدیریتی', sub: 'چاپ PDF تک‌کلیک', icon: FileBarChart2 },
  { id: 'data', label: 'داده و حریم خصوصی', sub: 'آپلود CSV و تنظیمات', icon: Database },
]

export default function Sidebar({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  urgentCount = 0,
  dataQualityScore = 96,
  aiStatus,
  apiSource,
  onGoLanding,
}) {
  const isLiveAI = aiStatus?.mode === 'live'

  const content = (
    <div className="flex flex-col h-full">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-2 px-4 py-4 border-b border-slate-200 dark:border-slate-800/80">
        <button
          onClick={onGoLanding}
          className="flex items-center gap-3 text-right min-w-0 cursor-pointer group"
          title="بازگشت به صفحه خوشامد"
        >
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 text-slate-950 flex items-center justify-center shrink-0 shadow-md shadow-amber-500/20 group-hover:scale-105 transition">
            <Activity className="w-5 h-5 stroke-[2.5]" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <h1 className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                نَبضِ مدیر
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                NabzModir AI
              </p>
            </div>
          )}
        </button>

        {/* Desktop collapse button */}
        <button
          onClick={onToggleCollapse}
          className="hidden lg:flex w-7 h-7 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          title={collapsed ? 'باز کردن منو' : 'جمع کردن منو'}
        >
          {collapsed ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>

        {/* Mobile close button */}
        <button
          onClick={onCloseMobile}
          className="lg:hidden w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              onClick={() => {
                onSelectTab(item.id)
                onCloseMobile()
              }}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition cursor-pointer group relative ${
                active
                  ? 'bg-gradient-to-l from-amber-400 to-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
              } ${collapsed ? 'justify-center' : ''}`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-slate-950' : 'text-slate-500 dark:text-slate-400 group-hover:text-amber-500'}`} />
              {!collapsed && (
                <div className="flex-1 text-right min-w-0">
                  <div className="text-xs font-bold truncate">{item.label}</div>
                  <div
                    className={`text-[10px] truncate ${
                      active ? 'text-slate-900/75' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {item.sub}
                  </div>
                </div>
              )}
              {item.id === 'actions' && urgentCount > 0 && (
                <span
                  className={`tabular-nums text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                    active
                      ? 'bg-slate-950 text-amber-300'
                      : 'bg-rose-500 text-white'
                  } ${collapsed ? 'absolute -top-1 -left-1' : ''}`}
                >
                  {toFaDigits(urgentCount)}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Bottom status panel */}
      {!collapsed && (
        <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 space-y-2.5">
          {/* Data Quality Score pill */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">نمره کیفیت داده</span>
              <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {toFaDigits(dataQualityScore)} / ۱۰۰
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-l from-emerald-400 to-cyan-500 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, dataQualityScore))}%` }}
              />
            </div>
          </div>

          {/* AI Engine Status */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">وضعیت هوش مصنوعی</span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] ${
                  isLiveAI
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {isLiveAI ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {isLiveAI ? 'AvalAI زنده' : 'آفلاین هوشمند'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-500" />
                ضدتوهم (قطعی)
              </span>
              <span dir="ltr" className="truncate max-w-[100px]">
                {apiSource === 'live-backend' ? aiStatus?.model || 'FastAPI' : 'Demo Preview'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:flex flex-col shrink-0 bg-white/95 dark:bg-slate-900/90 backdrop-blur-xl border-l border-slate-200 dark:border-slate-800/90 transition-all duration-200 sticky top-0 h-screen ${
          collapsed ? 'w-[74px]' : 'w-64'
        }`}
      >
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  )
}
