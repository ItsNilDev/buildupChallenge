const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']

export function toFaDigits(value) {
  if (value === null || value === undefined) return ''
  return String(value).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)])
}

export function formatNumberFa(num, maxFraction = 0) {
  if (num === null || num === undefined || Number.isNaN(Number(num))) return '—'
  const n = Number(num)
  const sign = n < 0 ? '−' : ''
  const formatted = Math.abs(n).toLocaleString('en-US', {
    maximumFractionDigits: maxFraction,
  })
  return sign + toFaDigits(formatted)
}

export function formatToman(amount, compact = false) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return '—'
  const n = Number(amount)
  const abs = Math.abs(n)
  const sign = n < 0 ? '−' : ''
  if (compact) {
    if (abs >= 1_000_000_000) {
      return `${sign}${toFaDigits((abs / 1_000_000_000).toFixed(2).replace(/\.00$/, ''))} میلیارد تومان`
    }
    if (abs >= 1_000_000) {
      const m = abs / 1_000_000
      const txt = m >= 100 ? Math.round(m).toString() : m.toFixed(1).replace(/\.0$/, '')
      return `${sign}${toFaDigits(txt)} میلیون تومان`
    }
    if (abs >= 1_000) {
      return `${sign}${toFaDigits(Math.round(abs / 1_000))} هزار تومان`
    }
  }
  return `${sign}${formatNumberFa(Math.round(abs))} تومان`
}

export function formatShortToman(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return '۰'
  const n = Number(amount)
  const abs = Math.abs(n)
  const sign = n < 0 ? '−' : ''
  if (abs >= 1_000_000_000) {
    return `${sign}${toFaDigits((abs / 1_000_000_000).toFixed(1).replace(/\.0$/, ''))} میلیارد`
  }
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000
    const txt = m >= 100 ? Math.round(m).toString() : m.toFixed(1).replace(/\.0$/, '')
    return `${sign}${toFaDigits(txt)} میلیون`
  }
  if (abs >= 1_000) {
    return `${sign}${toFaDigits(Math.round(abs / 1_000))} هزار`
  }
  return `${sign}${toFaDigits(Math.round(abs))}`
}

export function formatPercentFa(val, showSign = false) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '۰٪'
  const n = Number(val)
  const abs = Math.abs(n).toFixed(1).replace(/\.0$/, '')
  const sign = n < 0 ? '-' : showSign && n > 0 ? '+' : ''
  return `${sign}${toFaDigits(abs)}٪`
}

export function formatSignedPercentFa(val) {
  return formatPercentFa(val, true)
}

export function formatKpiValue(value, unit) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  if (unit === 'تومان') return formatToman(value, true)
  if (unit === '٪' || unit === '%') return `${toFaDigits(Number(value).toFixed(1).replace(/\.0$/, ''))}٪`
  if (unit === 'x') return `${toFaDigits(Number(value).toFixed(1))}x`
  return `${formatNumberFa(value, 1)} ${unit || ''}`.trim()
}

export function getStatusMeta(status) {
  switch (status) {
    case 'CRITICAL':
    case 'critical':
      return {
        label: 'بحرانی',
        badge: 'bg-red-50 text-red-700 border-red-200',
        dot: 'bg-red-600',
        stroke: '#dc2626',
        ring: 'border-red-200',
      }
    case 'WARNING':
    case 'warning':
      return {
        label: 'هشدار',
        badge: 'bg-amber-50 text-amber-800 border-amber-200',
        dot: 'bg-amber-600',
        stroke: '#d97706',
        ring: 'border-amber-200',
      }
    case 'POSITIVE':
    case 'ok':
    case 'healthy':
      return {
        label: 'مطلوب',
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dot: 'bg-emerald-600',
        stroke: '#059669',
        ring: 'border-emerald-200',
      }
    default:
      return {
        label: 'پایدار',
        badge: 'bg-slate-100 text-slate-700 border-slate-200',
        dot: 'bg-blue-600',
        stroke: '#2563eb',
        ring: 'border-slate-200',
      }
  }
}

export function getPriorityMeta(priorityLabel) {
  switch (priorityLabel) {
    case 'URGENT':
    case 'P0':
      return {
        label: 'فوری',
        badge: 'bg-red-50 text-red-700 border-red-200',
        bar: 'bg-red-600',
      }
    case 'HIGH':
    case 'P1':
      return {
        label: 'بالا',
        badge: 'bg-amber-50 text-amber-800 border-amber-200',
        bar: 'bg-amber-600',
      }
    case 'MEDIUM':
    case 'P2':
      return {
        label: 'متوسط',
        badge: 'bg-blue-50 text-blue-700 border-blue-200',
        bar: 'bg-blue-600',
      }
    default:
      return {
        label: 'کم',
        badge: 'bg-slate-100 text-slate-600 border-slate-200',
        bar: 'bg-slate-400',
      }
  }
}

export function getActionStatusMeta(status) {
  switch (status) {
    case 'APPROVED':
      return { label: 'تأیید شده', badge: 'bg-blue-50 text-blue-700 border-blue-200' }
    case 'IN_PROGRESS':
      return { label: 'در حال اجرا', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' }
    case 'DONE':
    case 'done':
      return { label: 'انجام شد', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
    case 'DISMISSED':
      return { label: 'بایگانی', badge: 'bg-slate-100 text-slate-500 border-slate-200' }
    default:
      return { label: 'در انتظار بررسی', badge: 'bg-amber-50 text-amber-800 border-amber-200' }
  }
}

export async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fallback
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } finally {
    document.body.removeChild(textarea)
  }
  return ok
}
