import React from 'react'
import { Bell, Bot, Menu, Plus, RefreshCw } from 'lucide-react'
import { toFaDigits } from '../../utils/format'

const ROLES = [
  { id: 'ceo', label: 'مدیرعامل' },
  { id: 'finance', label: 'مدیر مالی' },
  { id: 'inventory', label: 'مدیر انبار' },
  { id: 'logistics', label: 'لجستیک' },
]

export default function TopBar({
  pageTitle,
  businessName,
  reportDateJalali,
  role,
  onChangeRole,
  unreadCount = 0,
  onOpenMessages,
  onQuickEntry,
  onOpenAnalyst,
  onOpenMobileMenu,
  onRefresh,
  refreshing = false,
}) {
  return (
    <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 sm:px-6 h-16 flex items-center">
      <div className="max-w-[1440px] w-full mx-auto flex items-center justify-between gap-2.5 sm:gap-3">
        {/* Inline-start: Mobile Menu + Page Context */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="باز کردن منوی اصلی"
            className="lg:hidden w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 flex items-center justify-center cursor-pointer shrink-0"
          >
            <Menu className="w-[18px] h-[18px]" strokeWidth={1.6} />
          </button>

          <div className="min-w-0">
            <h1 className="text-[15px] sm:text-[15.5px] font-semibold text-slate-900 leading-tight truncate">
              {pageTitle}
            </h1>
            <div className="flex items-center gap-1.5 text-[11.5px] sm:text-[12px] text-slate-500 mt-0.5 min-w-0">
              <span className="hidden sm:inline truncate max-w-[260px]">
                {businessName || 'فروشگاه و پخش لوازم دیجیتال آوا'}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">·</span>
              <span className="text-slate-500 tabular-nums shrink-0">
                {toFaDigits(reportDateJalali || '۱۰ دی ۱۴۰۵')}
              </span>
            </div>
          </div>
        </div>

        {/* Inline-end: Role Selector (Responsive!) + Quiet Monochrome Chrome + Single Primary CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Desktop Pill Role Selector (>= xl) */}
          <nav
            aria-label="انتخاب نقش مدیریتی"
            className="hidden xl:inline-flex items-center bg-slate-100/90 border border-slate-200/70 p-0.5 rounded-lg gap-0.5"
          >
            {ROLES.map((r) => {
              const active = role === r.id
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onChangeRole(r.id)}
                  aria-pressed={active}
                  className={`px-3 h-7 rounded-md text-[12px] font-medium transition-colors duration-150 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {r.label}
                </button>
              )
            })}
          </nav>

          {/* Compact Role Dropdown for Mobile / Tablet / 13-inch Laptop (< xl) */}
          <select
            aria-label="انتخاب نقش مدیریتی"
            value={role}
            onChange={(e) => onChangeRole(e.target.value)}
            className="xl:hidden h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white px-2 text-[12px] font-medium text-slate-700 cursor-pointer"
          >
            {ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>

          {/* Secondary Action: Smart Analyst */}
          <button
            type="button"
            onClick={() => onOpenAnalyst(null)}
            aria-label="باز کردن تحلیلگر هوشمند"
            className="h-9 px-2.5 sm:px-3 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <Bot className="w-4 h-4 text-slate-500" strokeWidth={1.6} />
            <span className="hidden md:inline">تحلیلگر هوشمند</span>
          </button>

          {/* Single Primary CTA */}
          <button
            type="button"
            onClick={onQuickEntry}
            aria-label="ثبت رکورد جدید"
            className="h-9 px-2.5 sm:px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={1.7} />
            <span className="hidden sm:inline">ثبت جدید</span>
          </button>

          {/* Refresh */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="به‌روزرسانی"
            aria-label="به‌روزرسانی اطلاعات"
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 inline-flex items-center justify-center transition-colors duration-150 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-slate-900' : ''}`} strokeWidth={1.6} />
          </button>

          {/* Notification Bell */}
          <button
            type="button"
            onClick={onOpenMessages}
            aria-label="صندوق پیام‌ها و هشدارها"
            className="relative w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 inline-flex items-center justify-center transition-colors duration-150 cursor-pointer"
          >
            <Bell className="w-[17px] h-[17px]" strokeWidth={1.6} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-red-600 ring-2 ring-white" />
            )}
          </button>
        </div>
      </div>
    </header>
  )
}
