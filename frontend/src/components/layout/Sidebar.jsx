import React from 'react'
import {
  Bell,
  Bot,
  CheckSquare,
  CreditCard,
  LayoutGrid,
  LineChart,
  MapPin,
  Package,
  Settings,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { toFaDigits } from '../../utils/format'
import { useModalBehavior } from '../../utils/useModalBehavior'

// Calm Mercury/Stripe-grade navigation: 7 clean core destinations (secondary tools grouped inside tabs)
const PRIMARY_NAV = [
  { id: 'overview', label: 'داشبورد', icon: LayoutGrid },
  { id: 'finance', label: 'مالی و چک‌ها', icon: CreditCard },
  { id: 'inventory', label: 'انبار و فروش', icon: Package },
  { id: 'shipments', label: 'مرسولات ایران', icon: MapPin, badgeKey: 'shipIssues' },
  { id: 'messages', label: 'پیام‌ها و هشدارها', icon: Bell, badgeKey: 'unread', critical: true },
  { id: 'actions', label: 'اقدامات و پیگیری‌ها', icon: CheckSquare, badgeKey: 'pendingActions' },
  { id: 'analytics', label: 'تحلیل و گزارش PDF', icon: LineChart },
]

export default function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  businessName,
  reportDateJalali,
  unreadCount = 0,
  shipmentIssueCount = 0,
  pendingActionsCount = 0,
  aiStatus,
  onOpenAnalyst,
  onBackToLanding,
}) {
  const isLiveAI = aiStatus?.mode === 'live'
  useModalBehavior(mobileOpen, onCloseMobile)

  const counts = {
    unread: unreadCount,
    shipIssues: shipmentIssueCount,
    pendingActions: pendingActionsCount,
  }

  function renderNavButton(item) {
    const Icon = item.icon
    const active = activeTab === item.id || (item.id === 'analytics' && activeTab === 'reports')
    const count = item.badgeKey ? counts[item.badgeKey] || 0 : 0

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onSelectTab(item.id)
          onCloseMobile()
        }}
        className={`relative w-full h-9 flex items-center gap-2.5 px-3 rounded-lg text-[13px] text-start transition-colors duration-150 cursor-pointer ${
          active
            ? 'bg-white/[0.1] text-white font-medium'
            : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100 font-normal'
        }`}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute inset-y-2 start-0 w-[2.5px] rounded-full bg-blue-500"
          />
        )}
        <Icon
          className={`w-[17px] h-[17px] shrink-0 ${active ? 'text-white' : 'text-slate-400'}`}
          strokeWidth={1.6}
        />
        <span className="flex-1 truncate">{item.label}</span>
        {count > 0 && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tabular-nums text-slate-300 bg-white/[0.07] px-1.5 h-5 rounded-md">
            {item.critical && <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />}
            {toFaDigits(count)}
          </span>
        )}
      </button>
    )
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0f172a] text-slate-200 border-e border-white/[0.08]">
      {/* Brand Row */}
      <div className="flex items-center justify-between gap-2.5 px-4 py-4 border-b border-white/[0.07]">
        <button
          type="button"
          onClick={() => {
            onCloseMobile()
            onBackToLanding?.()
          }}
          title="بازگشت به صفحه معرفی مدیریار"
          className="flex items-center gap-3 min-w-0 text-start rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-white/[0.08] border border-white/[0.1] text-white flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
              <path
                d="M4 17L9 10L13.5 14L19.5 6.5"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="19.5" cy="6.5" r="2.2" fill="#3b82f6" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold text-white leading-tight truncate">
              مدیریار
            </div>
            <div className="text-[11.5px] text-slate-400 leading-tight mt-0.5 truncate">
              دستیار هوشمند مدیریت
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="بستن منو"
          className="lg:hidden w-8 h-8 rounded-lg bg-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" strokeWidth={1.6} />
        </button>
      </div>

      {/* Business Context */}
      <div className="mx-3 mt-3 mb-2 px-3 py-2.5 rounded-lg bg-white/[0.04] border border-white/[0.07]">
        <div className="text-[12.5px] font-medium text-slate-100 leading-snug truncate">
          {businessName || 'فروشگاه و پخش لوازم دیجیتال آوا'}
        </div>
        <div className="text-[11.5px] text-slate-400 mt-1 tabular-nums">
          {toFaDigits(reportDateJalali || '۱۰ دی ۱۴۰۵')}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-0.5" aria-label="منوی اصلی مدیریار">
        {PRIMARY_NAV.map(renderNavButton)}
      </nav>

      {/* Quiet Bottom Utilities (Settings + Smart Analyst + Connection Status) */}
      <div className="p-3 border-t border-white/[0.07] space-y-1">
        <button
          type="button"
          onClick={() => {
            onSelectTab('privacy')
            onCloseMobile()
          }}
          className={`relative w-full h-9 flex items-center gap-2.5 px-3 rounded-lg text-[13px] text-start transition-colors cursor-pointer ${
            activeTab === 'privacy'
              ? 'bg-white/[0.1] text-white font-medium'
              : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
          }`}
        >
          <Settings className="w-[17px] h-[17px] shrink-0" strokeWidth={1.6} />
          <span className="flex-1 truncate">تنظیمات، فایل و حریم خصوصی</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onCloseMobile()
            onOpenAnalyst(null)
          }}
          className="w-full h-9 flex items-center gap-2.5 px-3 rounded-lg text-[13px] text-start text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors cursor-pointer"
        >
          <Bot className="w-[17px] h-[17px] shrink-0 text-slate-400" strokeWidth={1.6} />
          <span className="flex-1 truncate font-medium">تحلیلگر هوشمند</span>
          {isLiveAI ? (
            <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.6} />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-slate-500 shrink-0" strokeWidth={1.6} />
          )}
        </button>
      </div>
    </div>
  )

  return (
    <>
      <aside className="no-print hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen z-40">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="منوی ناوبری مدیریار"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-[248px] max-w-[85vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  )
}
