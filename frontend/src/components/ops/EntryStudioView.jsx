import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Package,
  RotateCcw,
  Truck,
  Upload,
  Zap,
} from 'lucide-react'
import { formatShortToman, formatToman, toFaDigits, toLatinDigits } from '../../utils/format'

const ENTRY_TABS = [
  { id: 'cargo', label: 'ثبت بار و مرسوله', icon: Truck },
  { id: 'invoice', label: 'فاکتور و مرجوعی', icon: FileText },
  { id: 'check', label: 'چک و نقدینگی', icon: CreditCard },
  { id: 'inventory', label: 'موجودی انبار', icon: Package },
  { id: 'tools', label: 'اکسل و تست سریع', icon: Zap },
]

const CARGO_PRESETS = [
  { label: 'هدفون X-Pro', product: 'هدفون بلوتوثی مدل X-Pro', weight: 1.4, value: 12800000, packaging: 'ضدضربه' },
  { label: 'پاوربانک ۲۰ هزار', product: 'پاوربانک ۲۰ هزار فست‌شارژ', weight: 3.2, value: 16500000, packaging: 'استاندارد' },
  { label: 'کارتن عمده (۱۸ کیلو)', product: 'کارتن عمده لوازم جانبی', weight: 18, value: 34000000, packaging: 'استاندارد' },
  { label: 'مانیتور شکستنی', product: 'مانیتور گیمینگ ۲۷ اینچ', weight: 9.5, value: 29500000, packaging: 'شکستنی' },
  { label: 'پک VIP', product: 'پک ویژه تجهیزات VIP', weight: 2.5, value: 45000000, packaging: 'ضدضربه' },
]

const CARRIERS = ['تیپاکس', 'پست پیشتاز', 'چاپار', 'باربری', '__other__']
const PACKAGINGS = ['استاندارد', 'ضدضربه', 'شکستنی', 'یخچالی']
const PRIORITIES = ['عادی', 'فوری', 'ویژه']
const STATUSES = [
  { id: 'in_transit', label: 'در مسیر' },
  { id: 'delayed', label: 'تأخیر خورده' },
  { id: 'issue', label: 'دارای مشکل' },
  { id: 'delivered', label: 'تحویل شده' },
  { id: 'returned', label: 'مرجوعی' },
]

export default function EntryStudioView({
  opsData,
  initialTab = 'cargo',
  onSubmitShipment,
  onSubmitInvoice,
  onSubmitCheck,
  onSubmitInventory,
  onSimulateEvent,
  onUploadCsv,
  onResetDemo,
  onGoToPrivacyHygiene,
}) {
  const [tab, setTab] = useState(initialTab)
  const [submitting, setSubmitting] = useState(false)

  const allProvinces = opsData?.shipments?.all_provinces || []
  const activeProvinces = opsData?.shipments?.provinces || []
  const customers = opsData?.records?.customers || []
  const products = opsData?.records?.products || []
  const inventory = opsData?.records?.inventory || []
  const kpis = opsData?.kpis || {}
  const eventLog = (opsData?.event_log || []).slice(0, 6)

  // Cargo Form
  const [cargo, setCargo] = useState({
    province: 'خوزستان',
    city: 'اهواز',
    customer_name: 'فروشگاه نگین جنوب',
    product_name: 'هدفون بلوتوثی مدل X-Pro',
    carrier: 'تیپاکس',
    customCarrier: '',
    packaging: 'استاندارد',
    priority: 'عادی',
    status: 'in_transit',
    weight_kg: 2.5,
    package_count: 1,
    value_toman: 14500000,
    shipping_cost: 210000,
    eta_days: 2,
    elapsed_days: 1,
    postal_code: '',
    receiver_phone: '',
    issue_note: '',
  })

  // Invoice Form
  const [invoice, setInvoice] = useState({
    customer_id: '',
    product_id: '',
    qty: 2,
    unit_price: 1850000,
    status: 'paid',
    return_reason: '',
  })

  // Check Form
  const [check, setCheck] = useState({
    type: 'payable_check',
    amount: 45000000,
    due_in_days: 3,
    counterparty: 'شرکت پخش رایا',
  })

  // Inventory Form
  const [invMode, setInvMode] = useState('existing')
  const [invForm, setInvForm] = useState({
    product_id: '',
    stock_delta: 15,
    name: '',
    category: 'لوازم جانبی',
    stock_qty: 25,
    lead_time_days: 4,
    supplier_name: 'پخش دیجیتال پارس',
  })

  // CSV Upload
  const [csvFile, setCsvFile] = useState(null)

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  useEffect(() => {
    if (!invoice.customer_id && customers[0]) {
      setInvoice((prev) => ({ ...prev, customer_id: customers[0].customer_id }))
    }
    if (!invoice.product_id && products[0]) {
      setInvoice((prev) => ({
        ...prev,
        product_id: products[0].product_id,
        unit_price: products[0].default_price || prev.unit_price,
      }))
    }
    if (!invForm.product_id && inventory[0]) {
      setInvForm((prev) => ({ ...prev, product_id: inventory[0].product_id }))
    }
  }, [customers, products, inventory])

  const effectiveCarrier =
    cargo.carrier === '__other__' ? cargo.customCarrier.trim() || 'حمل اختصاصی' : cargo.carrier

  // Live Review-First Impact & Risk Evaluation
  const previewRisks = useMemo(() => {
    const risks = []
    if (tab === 'cargo') {
      const postalDigits = toLatinDigits(cargo.postal_code || '').replace(/\D/g, '')
      if (effectiveCarrier.includes('پست') && postalDigits.length < 10) {
        risks.push({ level: 'warn', text: 'کدپستی ۱۰ رقمی برای پست پیشتاز وارد نشده است' })
      }
      if ((cargo.packaging === 'شکستنی' || Number(cargo.weight_kg) >= 15) && cargo.packaging !== 'ضدضربه') {
        risks.push({ level: 'warn', text: 'بار شکستنی یا سنگین (۱۵ کیلو و بیشتر) بدون بسته‌بندی ضدضربه' })
      }
      if (Number(cargo.elapsed_days) > Number(cargo.eta_days) && cargo.status !== 'delivered') {
        risks.push({ level: 'crit', text: 'زمان ارسال از مهلت تحویل عبور کرده است؛ هشدار تأخیر ثبت می‌شود' })
      }
      if (['issue', 'returned', 'delayed'].includes(cargo.status)) {
        risks.push({ level: 'crit', text: 'پیام هشدار لجستیک بلافاصله در صندوق مدیر ثبت خواهد شد' })
      }
      const pStat = activeProvinces.find((p) => p.province === cargo.province)
      if (pStat?.risk_level === 'critical') {
        risks.push({ level: 'warn', text: `استان ${cargo.province} هم‌اکنون دارای گلوگاه بحرانی ارسال است` })
      }
    } else if (tab === 'invoice') {
      if (invoice.status === 'returned') {
        risks.push({ level: 'crit', text: 'ثبت مرجوعی باعث افزایش نرخ مرجوعی و ارسال هشدار فروش می‌شود' })
      } else if (invoice.status === 'unpaid') {
        risks.push({ level: 'warn', text: 'فاکتور نسیه به مانده مطالبات اضافه می‌شود' })
      }
    } else if (tab === 'check') {
      const bank = Number(kpis.bank_balance || 0)
      const checks7 = Number(kpis.upcoming_checks_7d || 0)
      const amt = Number(check.amount || 0)
      const newGap =
        check.type === 'payable_check' && Number(check.due_in_days) <= 7
          ? bank - (checks7 + amt)
          : check.type === 'bank_adjustment'
          ? bank + amt - checks7
          : bank - checks7
      if (newGap < 0) {
        risks.push({ level: 'crit', text: `تراز نقدینگی ۷ روزه با کسری ${formatShortToman(Math.abs(newGap))} تومان مواجه می‌شود` })
      }
    }
    return risks
  }, [tab, cargo, effectiveCarrier, activeProvinces, invoice, check, kpis])

  async function handleCargoSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    try {
      await onSubmitShipment({
        province: cargo.province,
        city: cargo.city,
        carrier: effectiveCarrier,
        customer_name: cargo.customer_name,
        product_name: cargo.product_name,
        value_toman: Number(cargo.value_toman || 0),
        status: cargo.status,
        eta_days: Number(cargo.eta_days === '' ? 2 : cargo.eta_days),
        elapsed_days: Number(cargo.elapsed_days === '' ? 0 : cargo.elapsed_days),
        issue_note: cargo.issue_note,
        weight_kg: Number(cargo.weight_kg || 1.5),
        package_count: Number(cargo.package_count || 1),
        packaging: cargo.packaging,
        priority: cargo.priority,
        shipping_cost: Number(cargo.shipping_cost || 0),
        postal_code: cargo.postal_code,
        receiver_phone: cargo.receiver_phone,
      })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleInvoiceSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    try {
      await onSubmitInvoice({
        customer_id: invoice.customer_id,
        product_id: invoice.product_id,
        qty: Number(invoice.qty),
        unit_price: Number(invoice.unit_price),
        status: invoice.status,
        return_reason: invoice.return_reason,
      })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCheckSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    try {
      await onSubmitCheck({
        type: check.type,
        amount: Number(check.amount),
        due_in_days: Number(check.due_in_days),
        counterparty: check.counterparty,
      })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleInventorySubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    try {
      if (invMode === 'existing') {
        await onSubmitInventory({
          product_id: invForm.product_id,
          stock_delta: Number(invForm.stock_delta),
        })
      } else {
        await onSubmitInventory({
          name: invForm.name,
          category: invForm.category,
          stock_qty: Number(invForm.stock_qty),
          lead_time_days: Number(invForm.lead_time_days),
          supplier_name: invForm.supplier_name,
        })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* 5 Focused Studio Tabs */}
      <div className="flex flex-wrap gap-2">
        {ENTRY_TABS.map((t) => {
          const Icon = t.icon
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-10 px-4 rounded-xl text-[13px] font-medium border inline-flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0f172a] text-white border-[#0f172a]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={1.65} />
              <span>{t.label}</span>
            </button>
          )
        })}
      </div>

      {/* Main 2-Column Split: Active Form (7 cols) + Live Risk Preview (5 cols) */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7">
          {/* TAB 1: CARGO / 31 PROVINCES */}
          {tab === 'cargo' && (
            <article className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15.5px] font-semibold text-slate-900">
                  ثبت بار و مرسوله جدید (پوشش ۳۱ استان)
                </h2>
                <span className="text-[11.5px] font-medium px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                  اتصال مستقیم به نقشه
                </span>
              </div>

              <form onSubmit={handleCargoSubmit} className="space-y-4 text-[13px]">
                {/* Quick Presets */}
                <div className="space-y-1.5">
                  <span className="text-[12px] text-slate-500 font-medium">انتخاب سریع شرح بار</span>
                  <div className="flex flex-wrap gap-1.5">
                    {CARGO_PRESETS.map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setCargo((prev) => ({
                            ...prev,
                            product_name: p.product,
                            weight_kg: p.weight,
                            value_toman: p.value,
                            packaging: p.packaging,
                          }))
                        }
                        className="px-2.5 py-1 rounded-md bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[12px] text-slate-700 cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">استان مقصد (۳۱ استان)</span>
                    <select
                      value={cargo.province}
                      onChange={(e) => {
                        const found = allProvinces.find((x) => x.province === e.target.value)
                        setCargo((prev) => ({
                          ...prev,
                          province: e.target.value,
                          city: found?.default_city || e.target.value,
                        }))
                      }}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3"
                    >
                      {(allProvinces.length > 0 ? allProvinces : activeProvinces).map((p) => (
                        <option key={p.province} value={p.province}>{p.province}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">شهر مقصد</span>
                    <input
                      type="text"
                      required
                      value={cargo.city}
                      onChange={(e) => setCargo({ ...cargo, city: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3"
                    />
                  </label>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">گیرنده / مشتری</span>
                    <input
                      type="text"
                      required
                      value={cargo.customer_name}
                      onChange={(e) => setCargo({ ...cargo, customer_name: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">شرح بار / کالا</span>
                    <input
                      type="text"
                      required
                      value={cargo.product_name}
                      onChange={(e) => setCargo({ ...cargo, product_name: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3"
                    />
                  </label>
                </div>

                {/* Carrier Pills */}
                <div className="space-y-1.5">
                  <span className="text-[12px] text-slate-600 font-medium">شرکت حمل‌ونقل</span>
                  <div className="flex flex-wrap gap-1.5">
                    {CARRIERS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCargo({ ...cargo, carrier: c })}
                        className={`h-8 px-3 rounded-lg text-[12px] font-medium border cursor-pointer ${
                          cargo.carrier === c
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {c === '__other__' ? 'سایر' : c}
                      </button>
                    ))}
                  </div>
                  {cargo.carrier === '__other__' && (
                    <input
                      type="text"
                      value={cargo.customCarrier}
                      onChange={(e) => setCargo({ ...cargo, customCarrier: e.target.value })}
                      placeholder="نام شرکت حمل دلخواه"
                      className="w-full h-9 rounded-lg border border-slate-200 px-3 mt-1.5"
                    />
                  )}
                </div>

                {/* Packaging & Priority */}
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="text-[12px] text-slate-600 font-medium">بسته‌بندی</span>
                    <div className="flex flex-wrap gap-1.5">
                      {PACKAGINGS.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setCargo({ ...cargo, packaging: p })}
                          className={`h-8 px-2.5 rounded-lg text-[12px] font-medium border cursor-pointer ${
                            cargo.packaging === p
                              ? 'bg-[#0f172a] text-white border-[#0f172a]'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[12px] text-slate-600 font-medium">اولویت ارسال</span>
                    <div className="flex flex-wrap gap-1.5">
                      {PRIORITIES.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setCargo({ ...cargo, priority: p })}
                          className={`h-8 px-3 rounded-lg text-[12px] font-medium border cursor-pointer ${
                            cargo.priority === p
                              ? 'bg-[#0f172a] text-white border-[#0f172a]'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Status */}
                <div className="space-y-1.5">
                  <span className="text-[12px] text-slate-600 font-medium">وضعیت فعلی مرسوله</span>
                  <div className="flex flex-wrap gap-1.5">
                    {STATUSES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setCargo({ ...cargo, status: s.id })}
                        className={`h-8 px-3 rounded-lg text-[12px] font-medium border cursor-pointer ${
                          cargo.status === s.id
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Numeric Specs */}
                <div className="grid grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">وزن (کیلو)</span>
                    <input
                      type="number"
                      step="any"
                      min="0.1"
                      dir="ltr"
                      value={cargo.weight_kg}
                      onChange={(e) => setCargo({ ...cargo, weight_kg: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">تعداد بسته</span>
                    <input
                      type="number"
                      min="1"
                      dir="ltr"
                      value={cargo.package_count}
                      onChange={(e) => setCargo({ ...cargo, package_count: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">ارزش (تومان)</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      dir="ltr"
                      value={cargo.value_toman}
                      onChange={(e) => setCargo({ ...cargo, value_toman: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end tabular-nums"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">کرایه (تومان)</span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      dir="ltr"
                      value={cargo.shipping_cost}
                      onChange={(e) => setCargo({ ...cargo, shipping_cost: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">مهلت (روز)</span>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      dir="ltr"
                      value={cargo.eta_days}
                      onChange={(e) => setCargo({ ...cargo, eta_days: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">سپری‌شده (روز)</span>
                    <input
                      type="number"
                      min="0"
                      max="60"
                      dir="ltr"
                      value={cargo.elapsed_days}
                      onChange={(e) => setCargo({ ...cargo, elapsed_days: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end tabular-nums"
                    />
                  </label>
                </div>

                <details className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <summary className="cursor-pointer text-[12.5px] font-medium text-slate-700 select-none">
                    اطلاعات تکمیلی (کدپستی، تلفن گیرنده و یادداشت)
                  </summary>
                  <div className="mt-3 space-y-3">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        dir="ltr"
                        placeholder="کدپستی ۱۰ رقمی"
                        value={cargo.postal_code}
                        onChange={(e) => setCargo({ ...cargo, postal_code: e.target.value })}
                        className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-end"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        placeholder="0912..."
                        value={cargo.receiver_phone}
                        onChange={(e) => setCargo({ ...cargo, receiver_phone: e.target.value })}
                        className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-end"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="شرح مشکل یا یادداشت اختیاری"
                      value={cargo.issue_note}
                      onChange={(e) => setCargo({ ...cargo, issue_note: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3"
                    />
                  </div>
                </details>

                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium text-[13.5px] cursor-pointer"
                >
                  {submitting ? 'در حال ثبت...' : 'تأیید و ثبت نهایی بار'}
                </button>
              </form>
            </article>
          )}

          {/* TAB 2: INVOICE / RETURN */}
          {tab === 'invoice' && (
            <article className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <h2 className="text-[15.5px] font-semibold text-slate-900">ثبت فاکتور فروش یا مرجوعی</h2>
              <form onSubmit={handleInvoiceSubmit} className="space-y-4 text-[13px]">
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">مشتری</span>
                    <select
                      value={invoice.customer_id}
                      onChange={(e) => setInvoice({ ...invoice, customer_id: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3"
                    >
                      {customers.map((c) => (
                        <option key={c.customer_id} value={c.customer_id}>
                          {c.name} ({c.tier})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">کالا</span>
                    <select
                      value={invoice.product_id}
                      onChange={(e) => {
                        const prod = products.find((p) => p.product_id === e.target.value)
                        setInvoice({
                          ...invoice,
                          product_id: e.target.value,
                          unit_price: prod?.default_price || invoice.unit_price,
                        })
                      }}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3"
                    >
                      {products.map((p) => (
                        <option key={p.product_id} value={p.product_id}>{p.name}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">تعداد</span>
                    <input
                      type="number"
                      min="1"
                      dir="ltr"
                      value={invoice.qty}
                      onChange={(e) => setInvoice({ ...invoice, qty: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3 text-end tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">قیمت واحد (تومان)</span>
                    <input
                      type="number"
                      min="1000"
                      step="any"
                      dir="ltr"
                      value={invoice.unit_price}
                      onChange={(e) => setInvoice({ ...invoice, unit_price: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3 text-end tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">وضعیت</span>
                    <select
                      value={invoice.status}
                      onChange={(e) => setInvoice({ ...invoice, status: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3"
                    >
                      <option value="paid">پرداخت‌شده</option>
                      <option value="unpaid">نسیه</option>
                      <option value="returned">مرجوعی</option>
                    </select>
                  </label>
                </div>

                {invoice.status === 'returned' && (
                  <label className="block space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">دلیل مرجوعی</span>
                    <input
                      type="text"
                      value={invoice.return_reason}
                      onChange={(e) => setInvoice({ ...invoice, return_reason: e.target.value })}
                      placeholder="مثلاً: خرابی کابل شارژ داخل جعبه"
                      className="w-full h-9 rounded-lg border border-slate-200 px-3"
                    />
                  </label>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-[13.5px] cursor-pointer"
                >
                  تأیید و ثبت نهایی فاکتور
                </button>
              </form>
            </article>
          )}

          {/* TAB 3: CHECK / CASH */}
          {tab === 'check' && (
            <article className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <h2 className="text-[15.5px] font-semibold text-slate-900">ثبت چک یا تعدیل نقدینگی بانک</h2>
              <form onSubmit={handleCheckSubmit} className="space-y-4 text-[13px]">
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">نوع تراکنش</span>
                    <select
                      value={check.type}
                      onChange={(e) => setCheck({ ...check, type: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3"
                    >
                      <option value="payable_check">چک پرداختی</option>
                      <option value="receivable_check">چک دریافتی</option>
                      <option value="bank_adjustment">تعدیل موجودی بانک</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">مبلغ (تومان)</span>
                    <input
                      type="number"
                      step="1000000"
                      dir="ltr"
                      value={check.amount}
                      onChange={(e) => setCheck({ ...check, amount: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3 text-end tabular-nums"
                    />
                  </label>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">سررسید (روز دیگر)</span>
                    <input
                      type="number"
                      min="0"
                      max="180"
                      dir="ltr"
                      value={check.due_in_days}
                      onChange={(e) => setCheck({ ...check, due_in_days: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3 text-end tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-slate-600 font-medium">طرف حساب</span>
                    <input
                      type="text"
                      required
                      value={check.counterparty}
                      onChange={(e) => setCheck({ ...check, counterparty: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 px-3"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-[13.5px] cursor-pointer"
                >
                  تأیید و ثبت تراکنش مالی
                </button>
              </form>
            </article>
          )}

          {/* TAB 4: INVENTORY */}
          {tab === 'inventory' && (
            <article className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15.5px] font-semibold text-slate-900">تغییر موجودی یا افزودن کالا</h2>
                <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setInvMode('existing')}
                    className={`px-3 h-7 rounded-md text-[12px] font-medium cursor-pointer ${
                      invMode === 'existing' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    کالای موجود
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvMode('new')}
                    className={`px-3 h-7 rounded-md text-[12px] font-medium cursor-pointer ${
                      invMode === 'new' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    کالای جدید
                  </button>
                </div>
              </div>

              <form onSubmit={handleInventorySubmit} className="space-y-4 text-[13px]">
                {invMode === 'existing' ? (
                  <div className="grid sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[12px] text-slate-600 font-medium">انتخاب کالا</span>
                      <select
                        value={invForm.product_id}
                        onChange={(e) => setInvForm({ ...invForm, product_id: e.target.value })}
                        className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3"
                      >
                        {inventory.map((it) => (
                          <option key={it.product_id} value={it.product_id}>
                            {it.name} (موجودی: {toFaDigits(it.stock_qty)})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[12px] text-slate-600 font-medium">تغییر موجودی (مثبت یا منفی)</span>
                      <input
                        type="number"
                        dir="ltr"
                        value={invForm.stock_delta}
                        onChange={(e) => setInvForm({ ...invForm, stock_delta: e.target.value })}
                        className="w-full h-9 rounded-lg border border-slate-200 px-3 text-end tabular-nums"
                      />
                    </label>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[12px] text-slate-600 font-medium">نام کالا</span>
                        <input
                          type="text"
                          required
                          value={invForm.name}
                          onChange={(e) => setInvForm({ ...invForm, name: e.target.value })}
                          placeholder="مثلاً: ساعت هوشمند سری ۹"
                          className="w-full h-9 rounded-lg border border-slate-200 px-3"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[12px] text-slate-600 font-medium">دسته‌بندی</span>
                        <input
                          type="text"
                          value={invForm.category}
                          onChange={(e) => setInvForm({ ...invForm, category: e.target.value })}
                          className="w-full h-9 rounded-lg border border-slate-200 px-3"
                        />
                      </label>
                    </div>
                    <div className="grid sm:grid-cols-3 gap-3">
                      <label className="space-y-1">
                        <span className="text-[12px] text-slate-600 font-medium">موجودی اولیه</span>
                        <input
                          type="number"
                          min="0"
                          dir="ltr"
                          value={invForm.stock_qty}
                          onChange={(e) => setInvForm({ ...invForm, stock_qty: e.target.value })}
                          className="w-full h-9 rounded-lg border border-slate-200 px-3 text-end tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[12px] text-slate-600 font-medium">زمان تأمین (روز)</span>
                        <input
                          type="number"
                          min="1"
                          dir="ltr"
                          value={invForm.lead_time_days}
                          onChange={(e) => setInvForm({ ...invForm, lead_time_days: e.target.value })}
                          className="w-full h-9 rounded-lg border border-slate-200 px-3 text-end tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[12px] text-slate-600 font-medium">تأمین‌کننده</span>
                        <input
                          type="text"
                          value={invForm.supplier_name}
                          onChange={(e) => setInvForm({ ...invForm, supplier_name: e.target.value })}
                          className="w-full h-9 rounded-lg border border-slate-200 px-3"
                        />
                      </label>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-[13.5px] cursor-pointer"
                >
                  تأیید و ذخیره انبار
                </button>
              </form>
            </article>
          )}

          {/* TAB 5: CSV & QUICK CRISIS TOOLS */}
          {tab === 'tools' && (
            <article className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15.5px] font-semibold text-slate-900">
                  ورود فایل CSV و شبیه‌سازی سریع بحران
                </h2>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    if (!window.confirm('آیا از بازنشانی کل داده‌های عملیاتی دمو به حالت اولیه مطمئن هستید؟')) return
                    setSubmitting(true)
                    try {
                      await onResetDemo()
                    } finally {
                      setSubmitting(false)
                    }
                  }}
                  className="h-8 px-3 rounded-lg bg-white hover:bg-red-50 disabled:opacity-50 text-red-600 border border-red-200 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  بازنشانی دمو
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="text-[12.5px] font-medium text-slate-600">تزریق فوری سناریوی بحران برای دمو</div>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSimulateEvent('returns_spike')}
                    className="p-3 rounded-xl bg-red-50/70 hover:bg-red-50 border border-red-200 text-red-800 text-[13px] font-medium text-start cursor-pointer"
                  >
                    ۵ مرجوعی جدید
                  </button>
                  <button
                    type="button"
                    onClick={() => onSimulateEvent('stock_drain')}
                    className="p-3 rounded-xl bg-amber-50/70 hover:bg-amber-50 border border-amber-200 text-amber-900 text-[13px] font-medium text-start cursor-pointer"
                  >
                    افت شدید موجودی انبار
                  </button>
                  <button
                    type="button"
                    onClick={() => onSimulateEvent('new_payable_check')}
                    className="p-3 rounded-xl bg-blue-50/70 hover:bg-blue-50 border border-blue-200 text-blue-800 text-[13px] font-medium text-start cursor-pointer"
                  >
                    چک پرداختی نزدیک
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="text-[12.5px] font-medium text-slate-600 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-blue-600" />
                  بارگذاری فایل CSV فاکتورهای فروش
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="flex-1 min-w-[200px] h-10 px-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:border-blue-400 flex items-center gap-2 text-[12.5px] text-slate-600 cursor-pointer">
                    <Upload className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="truncate">{csvFile ? csvFile.name : 'انتخاب فایل CSV...'}</span>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={!csvFile}
                    onClick={() => csvFile && onUploadCsv(csvFile)}
                    className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[13px] font-medium cursor-pointer"
                  >
                    بارگذاری
                  </button>
                  <a
                    href="/api/sample-csv"
                    download
                    className="h-10 px-3.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12.5px] font-medium inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    فایل نمونه
                  </a>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                <span className="text-slate-600">
                  فایل اکسل فارسی نامرتب دارید (ارقام فارسی، ریال/تومان، ردیف تکراری)؟
                </span>
                <button
                  type="button"
                  onClick={onGoToPrivacyHygiene}
                  className="text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
                >
                  باز کردن دروازه سلامت داده
                </button>
              </div>
            </article>
          )}
        </div>

        {/* Sticky Live Preview & Risk Assessment Column */}
        <article className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:sticky lg:top-20 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-slate-900">
              {tab === 'tools' ? 'وضعیت و رخدادهای زنده' : 'پیش‌نمایش زنده و ارزیابی ریسک'}
            </h3>
            {tab !== 'tools' && (
              <span
                className={`text-[11.5px] font-medium px-2.5 py-0.5 rounded-md border ${
                  previewRisks.some((r) => r.level === 'crit')
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : previewRisks.length > 0
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {previewRisks.some((r) => r.level === 'crit')
                  ? 'دارای ریسک بحرانی'
                  : previewRisks.length > 0
                  ? 'نیازمند توجه'
                  : 'آماده ثبت'}
              </span>
            )}
          </div>

          {/* Summary Grid */}
          <div className="grid grid-cols-2 gap-2.5 text-[12.5px]">
            {tab === 'cargo' && (
              <>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <div className="text-[11px] text-slate-500">مسیر ارسال</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    تهران به {cargo.province} ({cargo.city})
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <div className="text-[11px] text-slate-500">حامل و اولویت</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {effectiveCarrier} · {cargo.priority}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <div className="text-[11px] text-slate-500">مشخصات فیزیکی</div>
                  <div className="font-semibold text-slate-900 tabular-nums mt-0.5">
                    {toFaDigits(cargo.weight_kg)} کیلو · {toFaDigits(cargo.package_count)} بسته · {cargo.packaging}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <div className="text-[11px] text-slate-500">ارزش و کرایه</div>
                  <div className="font-semibold text-slate-900 tabular-nums mt-0.5">
                    {formatShortToman(cargo.value_toman)} / {formatShortToman(cargo.shipping_cost)}
                  </div>
                </div>
              </>
            )}

            {tab === 'invoice' && (
              <>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <div className="text-[11px] text-slate-500">جمع کل فاکتور</div>
                  <div className="font-semibold text-slate-900 tabular-nums mt-0.5">
                    {formatToman(Number(invoice.qty) * Number(invoice.unit_price))}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <div className="text-[11px] text-slate-500">اثر مالی</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {invoice.status === 'paid' ? 'افزایش مانده بانک' : invoice.status === 'unpaid' ? 'افزایش مطالبات' : 'ثبت مرجوعی'}
                  </div>
                </div>
              </>
            )}

            {tab === 'check' && (
              <>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <div className="text-[11px] text-slate-500">مبلغ تراکنش</div>
                  <div className="font-semibold text-slate-900 tabular-nums mt-0.5">
                    {formatToman(check.amount)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <div className="text-[11px] text-slate-500">سررسید</div>
                  <div className="font-semibold text-slate-900 tabular-nums mt-0.5">
                    {toFaDigits(check.due_in_days)} روز آینده
                  </div>
                </div>
              </>
            )}

            {tab === 'inventory' && (
              <div className="col-span-2 rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                <div className="text-[11px] text-slate-500">عملیات انبار</div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {invMode === 'existing'
                    ? `تغییر موجودی به میزان ${toFaDigits(invForm.stock_delta)} عدد`
                    : `افزودن کالای جدید با موجودی اولیه ${toFaDigits(invForm.stock_qty)} عدد`}
                </div>
              </div>
            )}
          </div>

          {/* Live Risks List */}
          {tab !== 'tools' && (previewRisks.length > 0 ? (
            <div className="space-y-2">
              {previewRisks.map((r, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl px-3 py-2.5 text-[12.5px] flex items-start gap-2 border ${
                    r.level === 'crit'
                      ? 'bg-red-50 text-red-800 border-red-200'
                      : 'bg-amber-50 text-amber-900 border-amber-200'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.7} />
                  <span>{r.text}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3 py-2.5 text-[12.5px] text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.7} />
              <span>پیش از ثبت هیچ خطای ساختاری یا ریسک فوری مشاهده نشد</span>
            </div>
          ))}

          {/* Compact Event Log */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between text-[12px] text-slate-500">
              <span className="font-medium text-slate-700">رخدادهای ثبت‌شده اخیر</span>
              <span className="tabular-nums">{toFaDigits(eventLog.length)}</span>
            </div>
            <ul className="space-y-1.5 max-h-44 overflow-y-auto text-[12px] text-slate-600">
              {eventLog.map((ev, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-slate-400 tabular-nums shrink-0 mt-0.5">
                    <Clock className="w-3 h-3" />
                    {toFaDigits(ev.time)}
                  </span>
                  <span className="leading-5">{toFaDigits(ev.message)}</span>
                </li>
              ))}
            </ul>
          </div>
        </article>
      </div>
    </div>
  )
}
