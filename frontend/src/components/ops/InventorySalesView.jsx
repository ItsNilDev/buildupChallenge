import React, { useState } from 'react'
import { Minus, Package, Plus } from 'lucide-react'
import { formatPercentFa, formatShortToman, toFaDigits } from '../../utils/format'

const INV_STATUS = {
  critical: { label: 'بحرانی', cls: 'bg-red-50 text-red-700 border-red-200' },
  warning: { label: 'کم‌موجود', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  dead_stock: { label: 'راکد', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  healthy: { label: 'مطلوب', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

export default function InventorySalesView({
  opsData,
  onAdjustInventory,
  onGoToInventoryEntry,
}) {
  const [customDeltas, setCustomDeltas] = useState({})
  const [busyProductId, setBusyProductId] = useState(null)
  const kpis = opsData?.kpis || {}
  const inventory = opsData?.records?.inventory || []

  const criticalCount = inventory.filter((i) => i.status === 'critical' || i.status === 'warning').length
  const deadCount = inventory.filter((i) => i.status === 'dead_stock').length
  const totalUnits = inventory.reduce((s, i) => s + Number(i.stock_qty || 0), 0)

  const cards = [
    {
      label: 'فروش هفته',
      value: formatShortToman(kpis.week_sales || 0),
      unit: 'تومان',
      badge: formatPercentFa(kpis.sales_change_pct || 0, true),
      badgeDir: 'ltr',
      tone: (kpis.sales_change_pct || 0) >= 0 ? 'text-emerald-700' : 'text-red-600',
    },
    {
      label: 'نرخ مرجوعی',
      value: formatPercentFa(kpis.return_rate_pct || 0),
      unit: '',
      badge: (kpis.return_rate_pct || 0) >= 6 ? 'بالاتر از سقف' : 'کنترل‌شده',
      badgeDir: 'rtl',
      tone: (kpis.return_rate_pct || 0) >= 6 ? 'text-red-600' : 'text-emerald-700',
    },
    {
      label: 'کالاهای کم‌موجود',
      value: toFaDigits(criticalCount),
      unit: 'قلم',
      badge: criticalCount > 0 ? 'نیاز به شارژ' : 'امن',
      badgeDir: 'rtl',
      tone: criticalCount > 0 ? 'text-red-600' : 'text-emerald-700',
    },
    {
      label: 'موجودی کل انبار',
      value: toFaDigits(totalUnits),
      unit: 'عدد',
      badge: `${toFaDigits(deadCount)} کالای راکد`,
      badgeDir: 'rtl',
      tone: 'text-slate-600',
    },
  ]

  async function runAdjust(productId, delta) {
    if (!delta || busyProductId) return
    setBusyProductId(productId)
    try {
      await onAdjustInventory({ product_id: productId, stock_delta: delta })
    } finally {
      setBusyProductId(null)
    }
  }

  async function handleCustomApply(productId) {
    const val = Number(customDeltas[productId])
    if (!val) return
    await runAdjust(productId, val)
    setCustomDeltas((prev) => ({ ...prev, [productId]: '' }))
  }

  return (
    <div className="space-y-6">
      {/* 4 Stat Cards — quiet monochrome */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c, idx) => (
          <div
            key={idx}
            className="rounded-xl bg-white border border-slate-200/80 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2.5"
          >
            <div className="text-[12px] text-slate-500">{c.label}</div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[20px] font-semibold text-slate-900 tabular-nums">{c.value}</span>
              {c.unit ? <span className="text-[12px] font-normal text-slate-500">{c.unit}</span> : null}
            </div>
            <div className="pt-2 border-t border-slate-100">
              <bdi dir={c.badgeDir} className={`text-[11.5px] font-medium tabular-nums ${c.tone}`}>
                {c.badge}
              </bdi>
            </div>
          </div>
        ))}
      </div>

      {/* Live Inventory Table */}
      <article className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-slate-500" strokeWidth={1.6} />
            <h2 className="text-[15px] font-semibold text-slate-900">موجودی زنده انبار</h2>
          </div>
          <button
            type="button"
            onClick={onGoToInventoryEntry}
            className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            افزودن کالای جدید
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[13px] text-start border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-[12px]">
                <th className="py-2.5 px-3 font-medium">کالا و دسته‌بندی</th>
                <th className="py-2.5 px-3 font-medium whitespace-nowrap">موجودی فعلی</th>
                <th className="py-2.5 px-3 font-medium whitespace-nowrap">پوشش فروش</th>
                <th className="py-2.5 px-3 font-medium">تأمین‌کننده</th>
                <th className="py-2.5 px-3 font-medium whitespace-nowrap">وضعیت</th>
                <th className="py-2.5 px-3 font-medium text-end whitespace-nowrap">ویرایش سریع / دلخواه</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inventory.map((it) => {
                const st = INV_STATUS[it.status] || INV_STATUS.healthy
                const isBusy = busyProductId === it.product_id
                const coverTxt =
                  it.days_of_cover !== null && it.days_of_cover !== undefined
                    ? `${toFaDigits(Number(it.days_of_cover).toFixed(1))} روز`
                    : 'بدون فروش اخیر'

                return (
                  <tr key={it.product_id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900">{it.name}</div>
                      <div className="text-[11.5px] text-slate-500">
                        <bdi dir="ltr" className="font-mono">{it.product_id}</bdi> · {it.category}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {toFaDigits(it.stock_qty)} عدد
                    </td>
                    <td className="py-3 px-3 text-slate-700 tabular-nums whitespace-nowrap">
                      <div>{coverTxt}</div>
                      <div className="text-[11.5px] text-slate-500">
                        فروش روزانه: {toFaDigits(Number(it.daily_velocity || 0).toFixed(1))}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-slate-800">{it.supplier_name}</div>
                      <div className="text-[11.5px] text-slate-500 tabular-nums">
                        زمان تأمین: {toFaDigits(it.lead_time_days)} روز
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`text-[11.5px] font-medium px-2 py-0.5 rounded border ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`افزایش ۱۰ عدد به موجودی ${it.name}`}
                          onClick={() => runAdjust(it.product_id, 10)}
                          className="h-7 px-2 rounded-md bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-700 border border-emerald-200 text-[11.5px] font-medium tabular-nums inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          ۱۰
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`کاهش ۵ عدد از موجودی ${it.name}`}
                          onClick={() => runAdjust(it.product_id, -5)}
                          className="h-7 px-2 rounded-md bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-700 border border-red-200 text-[11.5px] font-medium tabular-nums inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                          ۵
                        </button>
                        <input
                          type="number"
                          dir="ltr"
                          aria-label={`تغییر دلخواه موجودی ${it.name}`}
                          placeholder="±"
                          value={customDeltas[it.product_id] ?? ''}
                          onChange={(e) =>
                            setCustomDeltas((prev) => ({ ...prev, [it.product_id]: e.target.value }))
                          }
                          className="w-16 h-7 rounded-md border border-slate-200 px-2 text-[12px] text-center tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCustomApply(it.product_id)}
                          className="h-7 px-2.5 rounded-md bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-[11.5px] font-medium cursor-pointer"
                        >
                          اعمال
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  )
}
