import React, { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Bell,
  Bot,
  Check,
  CheckCheck,
  Link2,
  Loader2,
  MapPin,
} from 'lucide-react'
import { formatShortToman, toFaDigits } from '../../utils/format'

const DEPT_FILTERS = [
  { id: 'all', label: 'همه' },
  { id: 'unread', label: 'خوانده‌نشده' },
  { id: 'critical', label: 'بحرانی' },
  { id: 'finance', label: 'مالی' },
  { id: 'inventory', label: 'انبار' },
  { id: 'logistics', label: 'لجستیک' },
  { id: 'sales', label: 'فروش' },
  { id: 'customers', label: 'مشتریان' },
]

export default function MessagesAlertsView({
  messages = [],
  unreadCount = 0,
  alerts = [],
  workspaceId,
  onMarkRead,
  onMarkAllRead,
  onJumpToAction,
  onGoToShipments,
  onOpenFullAnalyst,
  onCorrelateContext,
  onCreateAction,
}) {
  // Progressive disclosure: show ONE focused tab at a time instead of stacking 4 sections
  const [subTab, setSubTab] = useState('inbox') // 'inbox' | 'alerts' | 'correlate'
  const [msgFilter, setMsgFilter] = useState('all')
  const [alertFilter, setAlertFilter] = useState('all')

  const [teamRaw, setTeamRaw] = useState('')
  const [correlating, setCorrelating] = useState(false)
  const [corrResult, setCorrResult] = useState(null)

  const filteredMessages = useMemo(() => {
    return messages.filter((m) => {
      if (msgFilter === 'all') return true
      if (msgFilter === 'unread') return !m.read
      if (msgFilter === 'critical') return m.severity === 'critical'
      return m.department === msgFilter
    })
  }, [messages, msgFilter])

  const filteredAlerts = useMemo(() => {
    return alertFilter === 'all' ? alerts : alerts.filter((a) => a.department === alertFilter)
  }, [alerts, alertFilter])

  async function handleCorrelate(e) {
    e.preventDefault()
    if (!teamRaw.trim() || correlating) return
    setCorrelating(true)
    try {
      const res = await onCorrelateContext({
        workspace_id: workspaceId,
        sender: 'گزارش تیم',
        channel: 'تلگرام',
        raw_messages: teamRaw.trim(),
      })
      setCorrResult(res)
    } finally {
      setCorrelating(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Focused Tab Bar + Quick Analyst Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap bg-slate-100 border border-slate-200/80 p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setSubTab('inbox')}
            className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'inbox'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bell className="w-3.5 h-3.5" strokeWidth={1.6} />
            صندوق پیام‌ها
            {unreadCount > 0 && (
              <span className="text-[11px] text-red-600 font-semibold tabular-nums">
                ({toFaDigits(unreadCount)})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('alerts')}
            className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'alerts'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.6} />
            هشدارهای بخش‌ها ({toFaDigits(alerts.length)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('correlate')}
            className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'correlate'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" strokeWidth={1.6} />
            تطبیق پیام‌های تیم
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenFullAnalyst(null)}
          className="h-9 px-3.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Bot className="w-4 h-4 text-slate-500" strokeWidth={1.6} />
          پرسش از تحلیلگر هوشمند
        </button>
      </div>

      {/* TAB 1: Manager Inbox */}
      {subTab === 'inbox' && (
        <article className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {DEPT_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setMsgFilter(f.id)}
                  className={`h-7 px-2.5 rounded-md text-[12px] font-medium border transition-colors cursor-pointer ${
                    msgFilter === f.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="h-7 px-2.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                خواندن همه
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {filteredMessages.map((m) => {
              const sev = m.severity || 'info'
              const dotCls =
                sev === 'critical'
                  ? 'bg-red-600'
                  : sev === 'warning'
                  ? 'bg-amber-600'
                  : 'bg-slate-400'
              const sevTextCls =
                sev === 'critical'
                  ? 'text-red-600'
                  : sev === 'warning'
                  ? 'text-amber-700'
                  : 'text-slate-600'

              return (
                <div
                  key={m.id}
                  className={`py-4 first:pt-1 last:pb-1 space-y-2.5 ${
                    !m.read ? 'bg-slate-50/60 -mx-3 px-3 rounded-xl' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[11.5px]">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${dotCls}`} />
                      <span className={`font-medium ${sevTextCls}`}>
                        {sev === 'critical' ? 'بحرانی' : sev === 'warning' ? 'هشدار' : 'اطلاع'}
                      </span>
                      <span className="text-slate-300">|</span>
                      <span className="text-slate-600">{m.department_label}</span>
                    </div>
                    <span className="text-[11.5px] text-slate-400 tabular-nums">{toFaDigits(m.time)}</span>
                  </div>

                  <h3 className="text-[14px] font-semibold text-slate-900 m-0">
                    {toFaDigits(m.title)}
                  </h3>

                  <details className="text-[12.5px] text-slate-600">
                    <summary className="cursor-pointer font-medium text-slate-600 hover:text-slate-950 select-none">
                      جزئیات و راهکار پیشنهادی
                    </summary>
                    <div className="mt-2 space-y-2 ps-3 border-s border-slate-200">
                      <p className="m-0 leading-6">{toFaDigits(m.body)}</p>
                      {m.suggested_fix && (
                        <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-slate-800">
                          <strong className="text-slate-900">پیشنهاد:</strong> {toFaDigits(m.suggested_fix)}
                        </div>
                      )}
                    </div>
                  </details>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {!m.read ? (
                      <button
                        type="button"
                        onClick={() => onMarkRead(m.id)}
                        className="h-7 px-2.5 rounded-md bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[12px] font-medium cursor-pointer"
                      >
                        علامت خوانده‌شده
                      </button>
                    ) : (
                      <span className="text-[12px] text-slate-400 inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5 text-slate-400" />
                        خوانده‌شده
                      </span>
                    )}

                    {m.related_action_id ? (
                      <button
                        type="button"
                        onClick={() => onJumpToAction(m.related_action_id)}
                        className="h-7 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[12px] font-medium cursor-pointer"
                      >
                        اجرای اقدام
                      </button>
                    ) : m.department === 'logistics' ? (
                      <button
                        type="button"
                        onClick={onGoToShipments}
                        className="h-7 px-3 rounded-md bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5 text-slate-500" />
                        نقشه ارسال
                      </button>
                    ) : null}
                  </div>
                </div>
              )
            })}
            {filteredMessages.length === 0 && (
              <div className="py-10 text-center text-[13px] text-slate-400">
                پیامی در این فیلتر وجود ندارد
              </div>
            )}
          </div>
        </article>
      )}

      {/* TAB 2: Department Alerts */}
      {subTab === 'alerts' && (
        <article className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {['all', 'finance', 'inventory', 'logistics', 'sales', 'customers'].map((dept) => {
              const labels = { all: 'همه', finance: 'مالی', inventory: 'انبار', logistics: 'لجستیک', sales: 'فروش', customers: 'مشتریان' }
              return (
                <button
                  key={dept}
                  type="button"
                  onClick={() => setAlertFilter(dept)}
                  className={`h-7 px-2.5 rounded-md text-[12px] font-medium border cursor-pointer ${
                    alertFilter === dept
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {labels[dept]}
                </button>
              )
            })}
          </div>

          <div className="divide-y divide-slate-100">
            {filteredAlerts.map((a) => (
              <div key={a.id} className="py-4 first:pt-1 last:pb-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        a.severity === 'critical' ? 'bg-red-600' : 'bg-amber-600'
                      }`}
                    />
                    <span className="font-medium text-slate-700">{a.department_label}</span>
                    {a.days_left !== null && a.days_left !== undefined && (
                      <span className="text-red-600 font-medium tabular-nums">
                        ({toFaDigits(a.days_left)} روز مانده)
                      </span>
                    )}
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    اثر مالی: {formatShortToman(a.impact_toman)} تومان
                  </span>
                </div>
                <h3 className="text-[14px] font-semibold text-slate-900 m-0">{toFaDigits(a.title)}</h3>
                <p className="text-[12.5px] text-slate-600 m-0 leading-6">{toFaDigits(a.description)}</p>
                <div className="flex items-center justify-between gap-2 pt-1 text-[12px] text-slate-500">
                  <span>ریشه: {toFaDigits(a.root_cause)}</span>
                  {a.related_action_id && (
                    <button
                      type="button"
                      onClick={() => onJumpToAction(a.related_action_id)}
                      className="text-slate-900 hover:text-blue-600 font-medium shrink-0 cursor-pointer"
                    >
                      مشاهده اقدام ←
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </article>
      )}

      {/* TAB 3: Team Messages Correlator */}
      {subTab === 'correlate' && (
        <article className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900">
                تطبیق پیام‌های پراکنده تیم با اعداد فروش
              </h2>
              <p className="text-[12px] text-slate-500 mt-0.5">
                پیام‌های تلگرام یا واتساپ تیم فنی، انبار یا پشتیبانی را بچسبانید تا ارتباط آن با افت شاخص‌ها مشخص شود
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setTeamRaw(
                  'از دیشب روی درگاه پرداخت خطای ۵۰۴ داریم و پرداخت‌های سایت تایم‌اوت می‌شن.\nتأمین‌کننده اصلی هدفون و پاوربانک اعلام کرد بار ۴ روز دیرتر می‌رسه.'
                )
              }
              className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-medium cursor-pointer"
            >
              درج پیام نمونه
            </button>
          </div>

          <form onSubmit={handleCorrelate} className="space-y-3">
            <textarea
              rows={4}
              value={teamRaw}
              onChange={(e) => setTeamRaw(e.target.value)}
              placeholder="پیام‌های تیم را اینجا بنویسید یا بچسبانید..."
              className="w-full rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-[13px] text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
            />
            <button
              type="submit"
              disabled={!teamRaw.trim() || correlating}
              className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              {correlating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              تطبیق پیام با شاخص‌ها
            </button>
          </form>

          {corrResult?.correlations?.length > 0 && (
            <div className="divide-y divide-slate-100 pt-2 border-t border-slate-100">
              {corrResult.correlations.map((c, idx) => (
                <div key={idx} className="py-3 text-[13px] space-y-1.5">
                  <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                    <span>ارتباط با: {c.kpi_title}</span>
                    <span className="text-[12px] text-emerald-700 tabular-nums">
                      اطمینان {toFaDigits(c.confidence ?? 90)}٪
                    </span>
                  </div>
                  <p className="m-0 text-slate-600 leading-6">{c.root_cause_insight}</p>
                  {c.suggested_action && (
                    <button
                      type="button"
                      onClick={() => onCreateAction({ ...c.suggested_action, workspace_id: workspaceId })}
                      className="text-[12px] font-medium text-blue-600 hover:underline cursor-pointer"
                    >
                      افزودن به صف اقدامات
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </article>
      )}
    </div>
  )
}
