import React from 'react'
import {
  Bot,
  Building2,
  Calendar,
  Menu,
  Moon,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react'

export default function TopBar({
  workspaces = [],
  activeWorkspaceId,
  onSwitchWorkspace,
  todayJalali = '۱۰ دی ۱۴۰۵',
  aiStatus,
  privacyMasking = true,
  onClickPrivacy,
  onOpenAnalyst,
  onOpenMobileMenu,
  theme,
  onToggleTheme,
  onRefresh,
  refreshing,
}) {
  const isLive = aiStatus?.mode === 'live'

  return (
    <header className="no-print sticky top-0 z-30 bg-white/85 dark:bg-slate-950/80 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800/80 px-4 lg:px-6 py-3">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Right side: Mobile menu + Scenario Switcher */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            aria-label="منو"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 bg-slate-100/90 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5">
            <Building2 className="w-4 h-4 text-amber-500 shrink-0" />
            <label htmlFor="workspace-select" className="sr-only">
              انتخاب سناریو
            </label>
            <select
              id="workspace-select"
              value={activeWorkspaceId || ''}
              onChange={(e) => onSwitchWorkspace(e.target.value)}
              className="bg-transparent text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none cursor-pointer max-w-[180px] sm:max-w-[260px] truncate"
            >
              {workspaces.map((ws) => (
                <option
                  key={ws.id}
                  value={ws.id}
                  className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  {ws.name}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <Calendar className="w-3.5 h-3.5 text-amber-500" />
            <span>{todayJalali}</span>
          </div>
        </div>

        {/* Left side: Status pills + Theme + Analyst CTA */}
        <div className="flex items-center gap-2">
          {/* AI mode badge */}
          <span
            className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border ${
              isLive
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border-emerald-500/25'
                : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
            }`}
          >
            {isLive ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {isLive ? 'AvalAI زنده' : 'آفلاین هوشمند'}
          </span>

          {/* Privacy Shield green badge */}
          <button
            onClick={onClickPrivacy}
            title="مشاهده و تنظیم سپر حریم خصوصی (PII Masking)"
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              privacyMasking
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-300 border-rose-500/30 hover:bg-rose-500/20'
            }`}
          >
            {privacyMasking ? (
              <ShieldCheck className="w-3.5 h-3.5" />
            ) : (
              <ShieldOff className="w-3.5 h-3.5" />
            )}
            <span className="hidden md:inline">
              {privacyMasking ? 'سپر حریم خصوصی فعال' : 'سپر حریم خصوصی غیرفعال'}
            </span>
          </button>

          {/* Refresh button */}
          <button
            onClick={onRefresh}
            disabled={refreshing}
            title="بروزرسانی داده‌ها"
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-amber-400/60 transition cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-amber-500' : ''}`} />
          </button>

          {/* Dark/Light toggle */}
          <button
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تاریک'}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-amber-400/60 transition cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Open Analyst Drawer */}
          <button
            onClick={() => onOpenAnalyst(null)}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            <span>تحلیلگر هوشمند</span>
          </button>
        </div>
      </div>
    </header>
  )
}
