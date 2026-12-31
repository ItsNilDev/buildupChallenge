import React, { useState } from 'react'
import { Check, CreditCard, FileWarning, Plus, SlidersHorizontal } from 'lucide-react'
import {
  formatShortToman,
  formatToman,
  toFaDigits,
} from '../../utils/format'
import SimulatorPage from '../simulator/SimulatorPage'

export default function FinanceChecksView({
  opsData,
  workspaceId,
  onSettleCheck,
  onPayInvoice,
  onGoToCheckEntry,
  onRunSimulator,
  onCreateAction,
}) {
  // Progressive disclosure: show ONE focused financial view at a time (Checks | Overdue | Simulator)
  const [subTab, setSubTab] = useState('checks') // 'checks' | 'overdue' | 'simulator'
  const kpis = opsData?.kpis || {}
  const checks = opsData?.records?.checks || []
  const overdueInvoices = opsData?.records?.overdue_invoices || []

  const bank = Number(kpis.bank_balance || 0)
  const checks7d = Number(kpis.upcoming_checks_7d || 0)
  const gap = bank - checks7d
  const overdue = Number(kpis.overdue_receivables || 0)

  const cards = [
    { label: 'مانده بانک', value: formatShortToman(bank), unit: 'تومان', badge: 'نقدینگی فعلی', tone: 'text-slate-600' },
    { label: 'چک‌های ۷ روز آینده', value: formatShortToman(checks7d), unit: 'تومان', badge: 'تعهد نزدیک', tone: 'text-amber-700' },
    { label: gap < 0 ? 'کسری نقدینگی پیش‌رو' : 'مازاد نقدینگی پیش‌رو', value: formatShortToman(Math.abs(gap)), unit: 'تومان', badge: gap < 0 ? 'نیاز به تأمین' : 'پایدار', tone: gap < 0 ? 'text-red-600' : 'text-emerald-700' },
    { label: 'مطالبات معوق', value: formatShortToman(overdue), unit: 'تومان', badge: `${toFaDigits(overdueInvoices.length)} فاکتور`, tone: overdue > 0 ? 'text-red-600' : 'text-emerald-700' },
  ]

  return (
    <div className="space-y-6">
      {/* 4 Quiet Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c, idx) => (
          <div
            key={idx}
            className="rounded-xl bg-white border border-slate-200/80 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2.5"
          >
            <div className="text-[12px] text-slate-500">{c.label}</div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[20px] font-semibold text-slate-900 tabular-nums">{c.value}</span>
              <span className="text-[12px] font-normal text-slate-500">{c.unit}</span>
            </div>
            <div className="pt-2 border-t border-slate-100">
              <span className={`text-[11.5px] font-medium tabular-nums ${c.tone}`}>
                {c.badge}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Focused View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap bg-slate-100 border border-slate-200/80 p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setSubTab('checks')}
            className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'checks'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" strokeWidth={1.6} />
            دفتر چک‌ها ({toFaDigits(checks.length)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('overdue')}
            className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'overdue'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileWarning className="w-3.5 h-3.5" strokeWidth={1.6} />
            مطالبات معوق ({toFaDigits(overdueInvoices.length)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('simulator')}
            className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              subTab === 'simulator'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.6} />
            شبیه‌ساز سود و نقدینگی
          </button>
        </div>

        <button
          type="button"
          onClick={onGoToCheckEntry}
          className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          ثبت چک یا تعدیل بانک
        </button>
      </div>

      {subTab === 'checks' && (
        <article className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
          <h2 className="text-[15px] font-semibold text-slate-900">دفتر چک‌ها و نقدینگی</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] text-start border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-[12px]">
                  <th className="py-2.5 px-3 font-medium">شناسه</th>
                  <th className="py-2.5 px-3 font-medium">نوع</th>
                  <th className="py-2.5 px-3 font-medium">طرف حساب</th>
                  <th className="py-2.5 px-3 font-medium">مبلغ</th>
                  <th className="py-2.5 px-3 font-medium">سررسید</th>
                  <th className="py-2.5 px-3 font-medium">مانده روز</th>
                  <th className="py-2.5 px-3 font-medium">وضعیت</th>
                  <th className="py-2.5 px-3 font-medium text-end">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {checks.map((ch) => {
                  const isPaid = ch.status === 'cleared' || ch.status === 'paid' || ch.status === 'settled'
                  const isBank = ch.type === 'bank_balance'
                  return (
                    <tr key={ch.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 font-mono text-[12px] text-slate-500">
                        <bdi dir="ltr">{ch.id}</bdi>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`text-[12px] font-medium ${
                            ch.type === 'payable_check'
                              ? 'text-red-600'
                              : ch.type === 'receivable_check'
                              ? 'text-emerald-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {ch.type_label || ch.type}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">{ch.counterparty}</td>
                      <td className="py-3 px-3 font-semibold text-slate-900 tabular-nums">
                        {formatToman(ch.amount)}
                      </td>
                      <td className="py-3 px-3 text-slate-600 tabular-nums">{toFaDigits(ch.due_date)}</td>
                      <td className="py-3 px-3 tabular-nums">
                        {isBank ? (
                          '—'
                        ) : (
                          <span className={ch.days_left <= 3 && !isPaid ? 'text-red-600 font-semibold' : 'text-slate-600'}>
                            {toFaDigits(ch.days_left)} روز
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span className="inline-flex items-center gap-1.5 text-[12px] text-slate-600">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isPaid || isBank ? 'bg-emerald-600' : 'bg-amber-600'
                            }`}
                          />
                          {isBank ? 'فعال' : isPaid ? 'پاس شده' : 'در انتظار'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-end">
                        {!isBank && !isPaid && (
                          <button
                            type="button"
                            onClick={() => onSettleCheck(ch.id)}
                            className="h-7 px-2.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            تسویه چک
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </article>
      )}

      {subTab === 'overdue' && (
        <article className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
          <h2 className="text-[15px] font-semibold text-slate-900">مطالبات سررسیدگذشته</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] text-start border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-[12px]">
                  <th className="py-2.5 px-3 font-medium">فاکتور</th>
                  <th className="py-2.5 px-3 font-medium">مشتری</th>
                  <th className="py-2.5 px-3 font-medium">کالا</th>
                  <th className="py-2.5 px-3 font-medium">مبلغ</th>
                  <th className="py-2.5 px-3 font-medium">سررسید</th>
                  <th className="py-2.5 px-3 font-medium">تأخیر</th>
                  <th className="py-2.5 px-3 font-medium text-end">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overdueInvoices.map((inv) => (
                  <tr key={inv.invoice_id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 font-mono text-[12px] text-slate-500">
                      <bdi dir="ltr">{inv.invoice_id}</bdi>
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900">{inv.customer_name}</td>
                    <td className="py-3 px-3 text-slate-600">{inv.product_name}</td>
                    <td className="py-3 px-3 font-semibold text-slate-900 tabular-nums">
                      {formatToman(inv.amount)}
                    </td>
                    <td className="py-3 px-3 text-slate-600 tabular-nums">{toFaDigits(inv.due_date)}</td>
                    <td className="py-3 px-3 text-[12px] font-medium text-red-600 tabular-nums">
                      {toFaDigits(inv.days_overdue)} روز تأخیر
                    </td>
                    <td className="py-3 px-3 text-end">
                      <button
                        type="button"
                        onClick={() => onPayInvoice(inv.invoice_id)}
                        className="h-7 px-2.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11.5px] font-medium cursor-pointer"
                      >
                        ثبت پرداخت
                      </button>
                    </td>
                  </tr>
                ))}
                {overdueInvoices.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      فاکتور سررسیدگذشته‌ای وجود ندارد
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </article>
      )}

      {subTab === 'simulator' && (
        <SimulatorPage
          workspaceId={workspaceId}
          onRunSimulator={onRunSimulator}
          onCreateAction={onCreateAction}
          theme="light"
        />
      )}
    </div>
  )
}
