const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']

export function toFaDigits(value) {
  if (value === null || value === undefined) return ''
  return String(value).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)])
}

export function formatNumberFa(num, maxFraction = 0) {
  if (num === null || num === undefined || Number.isNaN(Number(num))) return '—'
  const formatted = Number(num).toLocaleString('en-US', {
    maximumFractionDigits: maxFraction,
  })
  return toFaDigits(formatted)
}

export function formatToman(amount, compact = false) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return '—'
  const n = Number(amount)
  const abs = Math.abs(n)
  const sign = n < 0 ? '-' : ''
  if (compact) {
    if (abs >= 1_000_000_000) {
      return `${sign}${toFaDigits((abs / 1_000_000_000).toFixed(2).replace(/\.00$/, ''))} میلیارد تومان`
    }
    if (abs >= 1_000_000) {
      return `${sign}${toFaDigits((abs / 1_000_000).toFixed(1).replace(/\.0$/, ''))} میلیون تومان`
    }
    if (abs >= 1_000) {
      return `${sign}${toFaDigits(Math.round(abs / 1_000))} هزار تومان`
    }
  }
  return `${sign}${formatNumberFa(Math.round(abs))} تومان`
}

export function formatPercentFa(val, showSign = true) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—'
  const n = Number(val)
  const sign = showSign && n > 0 ? '+' : n < 0 ? '-' : ''
  const abs = Math.abs(n).toFixed(1).replace(/\.0$/, '')
  return `${toFaDigits(abs)}٪${sign === '+' ? '+' : sign === '-' ? '-' : ''}`
}

export function formatSignedPercentFa(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—'
  const n = Number(val)
  const abs = Math.abs(n).toFixed(1).replace(/\.0$/, '')
  if (n > 0) return `+${toFaDigits(abs)}٪`
  if (n < 0) return `-${toFaDigits(abs)}٪`
  return `${toFaDigits(abs)}٪`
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
      return {
        label: 'بحرانی',
        badge: 'bg-rose-500/15 text-rose-500 dark:text-rose-300 border-rose-500/30',
        dot: 'bg-rose-500',
        stroke: '#f43f5e',
        ring: 'border-rose-500/40',
      }
    case 'WARNING':
      return {
        label: 'هشدار',
        badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
        dot: 'bg-amber-500',
        stroke: '#f59e0b',
        ring: 'border-amber-500/40',
      }
    case 'POSITIVE':
      return {
        label: 'فرصت رشد',
        badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
        dot: 'bg-emerald-500',
        stroke: '#10b981',
        ring: 'border-emerald-500/40',
      }
    default:
      return {
        label: 'پایدار',
        badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
        dot: 'bg-sky-500',
        stroke: '#0ea5e9',
        ring: 'border-slate-200 dark:border-slate-800',
      }
  }
}

export function getPriorityMeta(priorityLabel) {
  switch (priorityLabel) {
    case 'URGENT':
      return {
        label: 'فوری',
        badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/35',
        bar: 'bg-rose-500',
      }
    case 'HIGH':
      return {
        label: 'بالا',
        badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/35',
        bar: 'bg-amber-500',
      }
    case 'MEDIUM':
      return {
        label: 'متوسط',
        badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/35',
        bar: 'bg-sky-500',
      }
    default:
      return {
        label: 'کم',
        badge: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
        bar: 'bg-slate-400',
      }
  }
}

export function getActionStatusMeta(status) {
  switch (status) {
    case 'APPROVED':
      return { label: 'تأیید شده', badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30' }
    case 'IN_PROGRESS':
      return { label: 'در حال اجرا', badge: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30' }
    case 'DONE':
      return { label: 'انجام شد', badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30' }
    case 'DISMISSED':
      return { label: 'تعویق/بایگانی', badge: 'bg-slate-500/15 text-slate-500 dark:text-slate-400 border-slate-500/25' }
    default:
      return { label: 'پیشنهاد AI', badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30' }
  }
}

export async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fallback below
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
