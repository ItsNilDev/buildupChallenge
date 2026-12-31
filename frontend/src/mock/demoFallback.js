import { formatKpiValue, formatToman, toFaDigits } from '../utils/format'

// 30-day Jalali dates ending on ۱۰ دی ۱۴۰۵ (matching API_CONTRACT.md)
const JALALI_DAYS = [
  '۱۱ آذر', '۱۲ آذر', '۱۳ آذر', '۱۴ آذر', '۱۵ آذر', '۱۶ آذر',
  '۱۷ آذر', '۱۸ آذر', '۱۹ آذر', '۲۰ آذر', '۲۱ آذر', '۲۲ آذر',
  '۲۳ آذر', '۲۴ آذر', '۲۵ آذر', '۲۶ آذر', '۲۷ آذر', '۲۸ آذر',
  '۲۹ آذر', '۳۰ آذر', '۱ دی', '۲ دی', '۳ دی', '۴ دی',
  '۵ دی', '۶ دی', '۷ دی', '۸ دی', '۹ دی', '۱۰ دی',
]

// Weekday index where index 29 is Thu/Wed — mark realistic Thu/Fri weekends every 7 days
const WEEKEND_INDICES = new Set([2, 3, 9, 10, 16, 17, 23, 24])

function makeIsoDate(idx) {
  const base = new Date('2026-12-02T00:00:00Z')
  base.setUTCDate(base.getUTCDate() + idx)
  return base.toISOString().slice(0, 10)
}

function generateSeries(baseMean, noiseAmp, unit, direction, finalOverride, weekendMult = 0.78, breakdownFn = null) {
  const points = []
  let seed = Math.round(baseMean * 13.7 + noiseAmp * 7.3) % 997
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647
    return ((seed % 1000) / 1000) * 2 - 1
  }

  for (let i = 0; i < 30; i++) {
    const is_weekend = WEEKEND_INDICES.has(i)
    const expected = is_weekend ? baseMean * weekendMult : baseMean
    let val = expected + nextRand() * noiseAmp
    if (i === 29 && finalOverride !== undefined && finalOverride !== null) {
      val = finalOverride
    }
    if (unit === 'تومان') val = Math.max(0, Math.round(val / 100000) * 100000)
    else if (unit === '٪' || unit === 'x') val = Math.max(0.1, Number(val.toFixed(2)))
    else val = Math.max(0, Math.round(val))

    points.push({
      date: makeIsoDate(i),
      jalali: JALALI_DAYS[i],
      value: val,
      is_weekend,
      is_anomaly: false,
      breakdown: breakdownFn ? breakdownFn(val, i) : null,
    })
  }
  return points
}

function evaluateMetric(metric, iranWeekendAware = true, sensitivity = 1.8) {
  const pts = metric.points
  const latest = pts[pts.length - 1]
  const refPoints = iranWeekendAware
    ? pts.slice(0, -1).filter((p) => p.is_weekend === latest.is_weekend)
    : pts.slice(0, -1)

  const values = (refPoints.length >= 4 ? refPoints : pts.slice(0, -1)).map((p) => p.value)
  const mean = values.reduce((a, b) => a + b, 0) / Math.max(values.length, 1)
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / Math.max(values.length, 1)
  const stdDev = Math.max(Math.sqrt(variance), Math.abs(mean) * 0.03, 0.05)

  const zScore = Number(((latest.value - mean) / stdDev).toFixed(2))
  const changePercent = Number((((latest.value - mean) / Math.max(Math.abs(mean), 0.001)) * 100).toFixed(1))

  const lowerBound = Number((mean - sensitivity * stdDev).toFixed(2))
  const upperBound = Number((mean + sensitivity * stdDev).toFixed(2))

  const isBadDirection =
    (metric.direction === 'UP_IS_GOOD' && zScore < 0) ||
    (metric.direction === 'DOWN_IS_GOOD' && zScore > 0)

  let status = 'NORMAL'
  if (isBadDirection && Math.abs(zScore) >= Math.max(2.3, sensitivity + 0.4)) status = 'CRITICAL'
  else if (isBadDirection && Math.abs(zScore) >= sensitivity) status = 'WARNING'
  else if (!isBadDirection && Math.abs(zScore) >= 2.0) status = 'POSITIVE'

  const enrichedPoints = pts.map((p, idx) => {
    const pRef = iranWeekendAware
      ? pts.filter((x, j) => j !== idx && x.is_weekend === p.is_weekend)
      : pts.filter((_, j) => j !== idx)
    const pVals = pRef.map((x) => x.value)
    const pMean = pVals.reduce((a, b) => a + b, 0) / Math.max(pVals.length, 1)
    const pStd = Math.max(
      Math.sqrt(pVals.reduce((a, v) => a + (v - pMean) ** 2, 0) / Math.max(pVals.length, 1)),
      Math.abs(pMean) * 0.03,
      0.05
    )
    const pZ = (p.value - pMean) / pStd
    const pBad =
      (metric.direction === 'UP_IS_GOOD' && pZ < 0) ||
      (metric.direction === 'DOWN_IS_GOOD' && pZ > 0)
    return {
      ...p,
      lower_bound: Math.max(0, Number((pMean - sensitivity * pStd).toFixed(2))),
      upper_bound: Number((pMean + sensitivity * pStd).toFixed(2)),
      z_score: Number(pZ.toFixed(2)),
      is_anomaly: pBad && Math.abs(pZ) >= sensitivity,
    }
  })

  const anomalies = enrichedPoints
    .filter((p) => p.is_anomaly)
    .map((p, i) => ({
      id: `${metric.key}-anom-${i + 1}`,
      metric_key: metric.key,
      metric_title: metric.title,
      date: p.date,
      jalali: p.jalali,
      value: p.value,
      formatted_value: formatKpiValue(p.value, metric.unit),
      expected_mean: Number(mean.toFixed(2)),
      z_score: p.z_score,
      change_percent: Number((((p.value - mean) / Math.max(Math.abs(mean), 0.001)) * 100).toFixed(1)),
      severity: Math.abs(p.z_score) >= 2.3 ? 'CRITICAL' : 'WARNING',
      why_short: metric.why_short,
      breakdown: p.breakdown,
      evidence_badge: `منبع: ${metric.title} • انحراف: ${toFaDigits(Math.abs(changePercent))}٪${changePercent < 0 ? '-' : '+'} • Z-Score: ${p.z_score}`,
    }))

  const evidenceBadge = `منبع: ${metric.title} • انحراف: ${toFaDigits(Math.abs(changePercent))}٪${changePercent < 0 ? '-' : '+'} • Z-Score: ${zScore}`

  return {
    ...metric,
    latest_value: latest.value,
    formatted_value: formatKpiValue(latest.value, metric.unit),
    baseline_mean: Number(mean.toFixed(2)),
    mean: Number(mean.toFixed(2)),
    std_dev: Number(stdDev.toFixed(2)),
    lower_bound: Math.max(0, lowerBound),
    upper_bound: upperBound,
    change_percent: changePercent,
    z_score: zScore,
    status,
    evidence_badge: evidenceBadge,
    points: enrichedPoints,
    sparkline: enrichedPoints.slice(-14).map((p) => ({
      date: p.date,
      jalali: p.jalali,
      value: p.value,
      is_weekend: p.is_weekend,
    })),
    anomalies,
  }
}

function buildInitialState() {
  const kalamarketMetrics = [
    {
      key: 'revenue',
      title: 'فروش روزانه',
      unit: 'تومان',
      direction: 'UP_IS_GOOD',
      target_value: 88000000,
      why_short: 'افت ۲۸٪ عمدتاً از کانال وب‌سایت هم‌زمان با خطای متناوب درگاه پرداخت؛ اینستاگرام پایدار است.',
      points: generateSeries(85000000, 14500000, 'تومان', 'UP_IS_GOOD', 61000000, 0.82, (val, idx) =>
        idx === 29
          ? [
              { label: 'وب‌سایت', value: 31000000, change_pct: -41.5 },
              { label: 'اینستاگرام', value: 22000000, change_pct: -2.1 },
              { label: 'فروش تلفنی / B2B', value: 8000000, change_pct: +4.0 },
            ]
          : [
              { label: 'وب‌سایت', value: Math.round(val * 0.62), change_pct: 1.2 },
              { label: 'اینستاگرام', value: Math.round(val * 0.27), change_pct: 2.0 },
              { label: 'فروش تلفنی / B2B', value: Math.round(val * 0.11), change_pct: 0.5 },
            ]
      ),
    },
    {
      key: 'conversion_rate',
      title: 'نرخ تبدیل وب‌سایت',
      unit: '٪',
      direction: 'UP_IS_GOOD',
      target_value: 3.5,
      why_short: 'افت شدید از ۳.۴٪ به ۲.۱٪ در مرحله پرداخت نهایی (Checkout) به دلیل تایم‌اوت درگاه بانکی.',
      points: generateSeries(3.4, 0.78, '٪', 'UP_IS_GOOD', 2.1, 0.94, (_, idx) =>
        idx === 29
          ? [
              { label: 'صفحه محصول ← سبد', value: 11.2, change_pct: -1.4 },
              { label: 'سبد ← درگاه پرداخت', value: 6.8, change_pct: -3.0 },
              { label: 'تکمیل پرداخت موفق', value: 2.1, change_pct: -38.2 },
            ]
          : null
      ),
    },
    {
      key: 'stockout_risk_count',
      title: 'کالاهای در خطر اتمام',
      unit: 'کالا',
      direction: 'DOWN_IS_GOOD',
      target_value: 1,
      why_short: '۴ کالای پرفروش (با سهم ۳۵٪ از کل فروش) کمتر از ۳ روز موجودی دارند.',
      points: generateSeries(1.4, 1.5, 'کالا', 'DOWN_IS_GOOD', 4, 1.0, (_, idx) =>
        idx === 29
          ? [
              { label: 'هندزفری بلوتوث Pro', value: 6, change_pct: -82 },
              { label: 'پاوربانک ۲۰ هزار فست', value: 9, change_pct: -74 },
              { label: 'ساعت هوشمند سری ۹', value: 4, change_pct: -86 },
              { label: 'کابل شارژ Type-C اصلی', value: 12, change_pct: -68 },
            ]
          : null
      ),
    },
    {
      key: 'support_response_min',
      title: 'زمان پاسخگویی پشتیبانی',
      unit: 'دقیقه',
      direction: 'DOWN_IS_GOOD',
      target_value: 15,
      why_short: 'جهش از ۱۲ به ۴۷ دقیقه هم‌زمان با انباشت ۱۹ تیکت بی‌پاسخ درباره خطای پرداخت.',
      points: generateSeries(14, 18, 'دقیقه', 'DOWN_IS_GOOD', 47, 1.15, (_, idx) =>
        idx === 29
          ? [
              { label: 'تیکت خطای درگاه', value: 11, change_pct: +240 },
              { label: 'پیگیری ارسال', value: 5, change_pct: +12 },
              { label: 'موجودی کالا', value: 3, change_pct: +50 },
            ]
          : null
      ),
    },
    {
      key: 'aov',
      title: 'میانگین سبد خرید',
      unit: 'تومان',
      direction: 'UP_IS_GOOD',
      target_value: 1450000,
      why_short: 'رشد سالم +۴.۲٪ به لطف باندل لوازم جانبی در سفارش‌های اینستاگرام.',
      points: generateSeries(1450000, 110000, 'تومان', 'UP_IS_GOOD', 1510000, 1.03),
    },
    {
      key: 'roas',
      title: 'بازگشت هزینه تبلیغات',
      unit: 'x',
      direction: 'UP_IS_GOOD',
      target_value: 4.2,
      why_short: 'افت موقت از ۴.۲x به ۳.۱x ناشی از هدررفت ترافیک کمپین روی صفحه پرداخت دچار خطا.',
      points: generateSeries(4.2, 0.95, 'x', 'UP_IS_GOOD', 3.1, 0.92),
    },
  ]

  const rayaparsMetrics = [
    {
      key: 'mrr_pipeline',
      title: 'ارزش قیف فروش فعال',
      unit: 'تومان',
      direction: 'UP_IS_GOOD',
      target_value: 1850000000,
      why_short: 'توقف ۳ قرارداد سازمانی در مرحله تاییدیه فنی به مدت بیش از ۱۲ روز.',
      points: generateSeries(1800000000, 95000000, 'تومان', 'UP_IS_GOOD', 1420000000, 0.98, (_, idx) =>
        idx === 29
          ? [
              { label: 'مرحله دمو', value: 520000000, change_pct: +5.2 },
              { label: 'تاییدیه فنی (راکد)', value: 640000000, change_pct: -31.0 },
              { label: 'پیش‌فاکتور نهایی', value: 260000000, change_pct: -18.4 },
            ]
          : null
      ),
    },
    {
      key: 'overdue_invoices',
      title: 'فاکتورهای معوقه',
      unit: 'تومان',
      direction: 'DOWN_IS_GOOD',
      target_value: 180000000,
      why_short: 'افزایش مطالبات بیش از ۳۰ روز به ۴۶۰ میلیون تومان در ۴ مشتری کلیدی.',
      points: generateSeries(210000000, 22000000, 'تومان', 'DOWN_IS_GOOD', 460000000, 1.0),
    },
    {
      key: 'qualified_leads',
      title: 'سرنخ‌های واجد شرایط هفتگی',
      unit: 'سرنخ',
      direction: 'UP_IS_GOOD',
      target_value: 28,
      why_short: 'رشد +۲۹٪ ورودی سرنخ پس از وبینار اتوماسیون مالی.',
      points: generateSeries(24, 2.5, 'سرنخ', 'UP_IS_GOOD', 31, 0.65),
    },
    {
      key: 'deal_cycle_days',
      title: 'میانگین زمان بستن قرارداد',
      unit: 'روز',
      direction: 'DOWN_IS_GOOD',
      target_value: 21,
      why_short: 'طولانی‌شدن چرخه فروش از ۲۱ به ۳۳ روز به دلیل تاخیر در ارسال پروپوزال امنیتی.',
      points: generateSeries(21, 2.0, 'روز', 'DOWN_IS_GOOD', 33, 1.0),
    },
    {
      key: 'net_retention',
      title: 'نرخ تمدید اشتراک سالانه',
      unit: '٪',
      direction: 'UP_IS_GOOD',
      target_value: 92,
      why_short: 'پایدار در سطح ۹۳.۵٪ در میان مشتریان سازمانی.',
      points: generateSeries(92.5, 1.1, '٪', 'UP_IS_GOOD', 93.5, 1.0),
    },
  ]

  const cafedidarMetrics = [
    {
      key: 'branch_sales',
      title: 'فروش روزانه ۳ شعبه',
      unit: 'تومان',
      direction: 'UP_IS_GOOD',
      target_value: 68000000,
      why_short: 'افت ۲۲٪ در شعبه سعادت‌آباد به دلیل قطعی دستگاه اسپرسو در شیفت صبح.',
      points: generateSeries(66000000, 3800000, 'تومان', 'UP_IS_GOOD', 51500000, 1.24, (_, idx) =>
        idx === 29
          ? [
              { label: 'شعبه ونک', value: 23000000, change_pct: +2.4 },
              { label: 'شعبه جردن', value: 19500000, change_pct: -1.1 },
              { label: 'شعبه سعادت‌آباد', value: 9000000, change_pct: -49.5 },
            ]
          : null
      ),
    },
    {
      key: 'waste_rate',
      title: 'نرخ ضایعات مواد اولیه',
      unit: '٪',
      direction: 'DOWN_IS_GOOD',
      target_value: 3.5,
      why_short: 'جهش ضایعات شیر و کیک به ۷.۸٪ ناشی از سفارش مازاد در شعبه جردن.',
      points: generateSeries(3.6, 0.45, '٪', 'DOWN_IS_GOOD', 7.8, 1.08),
    },
    {
      key: 'avg_receipt',
      title: 'میانگین هر فاکتور',
      unit: 'تومان',
      direction: 'UP_IS_GOOD',
      target_value: 320000,
      why_short: 'رشد +۱۲٪ پس از معرفی منوی صبحانه ترکیبی.',
      points: generateSeries(315000, 14000, 'تومان', 'UP_IS_GOOD', 355000, 1.12),
    },
    {
      key: 'csat_score',
      title: 'رضایت مشتریان (CSAT)',
      unit: '٪',
      direction: 'UP_IS_GOOD',
      target_value: 90,
      why_short: 'کاهش خفیف به ۸۳٪ به دلیل صف انتظار ۲۰ دقیقه‌ای در شعبه سعادت‌آباد.',
      points: generateSeries(91, 1.6, '٪', 'UP_IS_GOOD', 83, 0.98),
    },
    {
      key: 'repeat_customers',
      title: 'مشتریان بازگشتی هفتگی',
      unit: '٪',
      direction: 'UP_IS_GOOD',
      target_value: 45,
      why_short: 'عملکرد خوب باشگاه مشتریان با رشد +۵٪.',
      points: generateSeries(44, 2.0, '٪', 'UP_IS_GOOD', 47, 1.05),
    },
  ]

  return {
    activeWorkspaceId: 'kalamarket',
    workspaces: {
      kalamarket: {
        id: 'kalamarket',
        slug: 'kalamarket',
        name: 'فروشگاه آنلاین کالامارکت',
        industry: 'ecommerce',
        currency: 'تومان',
        data_quality_score: 96,
        iran_weekend_aware: true,
        privacy_masking: true,
        anomaly_sensitivity: 1.8,
        ai_model: 'gpt-4o-mini',
        team_members: [
          { name: 'امیر کریمی', role: 'مدیر فنی' },
          { name: 'مهدی رضایی', role: 'مسئول انبار' },
          { name: 'نگین حسینی', role: 'سرپرست پشتیبانی' },
          { name: 'سارا احمدی', role: 'مدیر فروش و مارکتینگ' },
        ],
        rawMetrics: kalamarketMetrics,
        brief: {
          id: 1,
          headline: 'افت ۲۸٪ فروش وب‌سایت هم‌زمان با خطای درگاه پرداخت؛ نیازمند اقدام فوری فنی و تأمین ۴ کالای پرفروش',
          highlights: [
            'میانگین سبد خرید با رشد +۴.۲٪ به ۱.۵۱ میلیون تومان رسید و کانال اینستاگرام کاملاً پایدار ماند.',
            'باندل لوازم جانبی باعث حفظ حاشیه سود سفارش‌های ثبت‌شده در ۲۴ ساعت گذشته شد.',
          ],
          risks: [
            'افت ۲۸٪ فروش روزانه (۶۱ در برابر میانگین ۸۵ میلیون تومان) و سقوط نرخ تبدیل وب‌سایت به ۲.۱٪ (Z-Score: -2.75).',
            '۴ کالای پرفروش با سهم ۳۵٪ فروش در آستانه اتمام موجودی هستند و زمان پاسخگویی پشتیبانی به ۴۷ دقیقه رسیده است.',
          ],
          focus_of_day: 'سوییچ فوری به درگاه پرداخت پشتیبان، ثبت سفارش اضطراری ۴ کالای پرفروش و ارسال پاسخ گروهی به ۱۹ تیکت منتظر.',
          generated_by: 'FALLBACK',
          whatsapp_text:
            '📊 خلاصه صبحگاهی کالامارکت (۱۰ دی ۱۴۰۵)\n• سلامت کسب‌وکار: ۶۸/۱۰۰ (نیازمند توجه)\n• بحران اول: افت ۲۸٪ فروش وب‌سایت به دلیل خطای متناوب درگاه پرداخت\n• بحران دوم: ۴ کالای پرفروش زیر ۳ روز موجودی دارند\n• تمرکز امروز: فعال‌سازی درگاه پشتیبان + شارژ اضطراری انبار + کاهش صف ۱۹ تیکت پشتیبانی.',
          created_at: new Date().toISOString(),
        },
        actions: [
          {
            id: 101,
            workspace_id: 'kalamarket',
            title: 'سوییچ فوری به درگاه پرداخت پشتیبان و بررسی تایم‌اوت زرین‌پال/شاپرک',
            description: 'بررسی لاگ‌های خطای ۵۰۴ صفحه تسویه و فعال‌سازی درگاه دوم برای جلوگیری از ریزش سبد خرید.',
            rationale: 'نرخ تبدیل وب‌سایت از ۳.۴٪ به ۲.۱٪ سقوط کرده در حالی که ترافیک ثابت بوده و پیام تیم فنی خطای درگاه را تأیید می‌کند.',
            category: 'فنی و پرداخت',
            metric_key: 'conversion_rate',
            evidence_badge: 'منبع: نرخ تبدیل وب‌سایت • انحراف: ۳۸.۲٪- • Z-Score: -2.91',
            financial_impact_toman: 24000000,
            impact_score: 9.6,
            urgency_score: 9.8,
            priority_score: 97,
            priority_label: 'URGENT',
            priority_label_fa: 'فوری',
            estimated_minutes: 30,
            assignee_name: 'امیر کریمی',
            assignee_role: 'مدیر فنی',
            draft_messages: {
              formal:
                'سلام مهندس کریمی، با توجه به افت ۳۸ درصدی نرخ تبدیل وب‌سایت و گزارش خطای درگاه پرداخت در ۲۴ ساعت گذشته (زیان روزانه حدود ۲۴ میلیون تومان)، لطفاً حداکثر تا ساعت ۱۳ درگاه پرداخت پشتیبان را فعال و گزارش فنی خطا را ارسال فرمایید.',
              friendly:
                'سلام امیر جان، خسته نباشی. آمار فروش نشون می‌ده خطای درگاه امروز روی پرداخت‌های سایت اثر گذاشته و حدود ۲۴ میلیون فروش رو عقب انداخته. ممنون می‌شم همین الان درگاه دوم رو بیاری بالا و بهم خبر بدی تا ترافیک کمپین هدر نره.',
              firm:
                'امیر عزیز، اولویت مطلق امروز رفع خطای درگاه پرداخت است؛ هر ساعت تاخیر حدود ۱ میلیون تومان ریزش فروش ایجاد می‌کند. لطفاً تا ۳۰ دقیقه آینده درگاه پشتیبان فعال شود و تاییدیه تست پرداخت موفق را همین‌جا بفرست.',
            },
            status: 'SUGGESTED',
            source: 'AI_ANOMALY',
            created_at: new Date().toISOString(),
          },
          {
            id: 102,
            workspace_id: 'kalamarket',
            title: 'ثبت سفارش اضطراری ۴ کالای پرفروش از تأمین‌کننده جایگزین',
            description: 'تأمین فوری هندزفری بلوتوث Pro، پاوربانک ۲۰ هزار و ساعت هوشمند که ۳۵٪ فروش روزانه را تشکیل می‌دهند.',
            rationale: 'موجودی این ۴ کالا کمتر از ۷۲ ساعت دوام می‌آورد و تأمین‌کننده اصلی تا هفته آینده ارسال ندارد.',
            category: 'انبار و تأمین',
            metric_key: 'stockout_risk_count',
            evidence_badge: 'منبع: کالاهای در خطر اتمام • مقدار: ۴ کالا • Z-Score: +2.85',
            financial_impact_toman: 18500000,
            impact_score: 8.8,
            urgency_score: 9.0,
            priority_score: 89,
            priority_label: 'URGENT',
            priority_label_fa: 'فوری',
            estimated_minutes: 45,
            assignee_name: 'مهدی رضایی',
            assignee_role: 'مسئول انبار',
            draft_messages: {
              formal:
                'سلام آقای رضایی، موجودی ۴ کالای پرفروش (با سهم ۳۵ درصدی فروش) به سطح بحرانی رسیده است. لطفاً امروز تا پایان وقت اداری از تأمین‌کننده جایگزین استعلام فوری گرفته و پیش‌فاکتور شارژ اضطراری انبار را برای تأیید ارسال کنید.',
              friendly:
                'سلام مهدی جان، ممنون از اطلاعت درباره تأخیر تأمین‌کننده. چون این ۴ تا کالا ۳۵٪ فروش ما رو می‌سازن، لطفاً سریع با تأمین‌کننده دوم هماهنگ کن حداقل برای یک هفته شارژ کنیم که سایت خالی نمونه.',
              firm:
                'آقای رضایی، نباید اجازه بدهیم ۴ کالای اصلی فروشگاه ناموجود شوند. لطفاً حداکثر تا ۲ ساعت آینده سفارش اضطراری از تأمین‌کننده جایگزین نهایی و زمان تحویل دقیق اعلام شود.',
            },
            status: 'SUGGESTED',
            source: 'AI_ANOMALY',
            created_at: new Date().toISOString(),
          },
          {
            id: 103,
            workspace_id: 'kalamarket',
            title: 'پاسخ‌گویی ضربتی به ۱۹ تیکت منتظر و ارسال پیامک عذرخواهی + کد تخفیف ۵٪',
            description: 'کاهش زمان پاسخگویی پشتیبانی از ۴۷ دقیقه به زیر ۱۵ دقیقه برای مشتریانی که در پرداخت دچار خطا شده‌اند.',
            rationale: '۱۱ تیکت از ۱۹ تیکت باز مربوط به خطای درگاه هستند؛ بازگرداندن این مشتریان سریع‌ترین راه جبران فروش امروز است.',
            category: 'پشتیبانی و مشتری',
            metric_key: 'support_response_min',
            evidence_badge: 'منبع: زمان پاسخگویی پشتیبانی • انحراف: +۲۹۱٪ • Z-Score: +2.64',
            financial_impact_toman: 9200000,
            impact_score: 7.8,
            urgency_score: 8.6,
            priority_score: 82,
            priority_label: 'URGENT',
            priority_label_fa: 'فوری',
            estimated_minutes: 40,
            assignee_name: 'نگین حسینی',
            assignee_role: 'سرپرست پشتیبانی',
            draft_messages: {
              formal:
                'سرکار خانم حسینی، با توجه به افزایش زمان پاسخگویی به ۴۷ دقیقه و انباشت ۱۹ تیکت مرتبط با درگاه پرداخت، لطفاً اولویت تیم پشتیبانی را بر تماس و ارسال لینک پرداخت مجدد برای این مشتریان قرار دهید.',
              friendly:
                'سلام نگین جان، می‌دونم امروز بخاطر خطای درگاه حجم تیکت‌ها زیاد شده و خسته نباشید. لطفاً برای اون ۱۱ مشتری خطای پرداخت یه پیام دلجویی با کد تخفیف ۵٪ بفرستید تا سفارش‌شون از دست نره.',
              firm:
                'خانم حسینی، صف ۱۹ تیکت بی‌پاسخ باید تا ۲ ساعت آینده به صفر برسد و میانگین پاسخ به زیر ۱۵ دقیقه برگردد. لطفاً گزارش تسویه تیکت‌های پرداخت ناموفق را ساعت ۱۵ ارسال کنید.',
            },
            status: 'APPROVED',
            source: 'AI_ANOMALY',
            created_at: new Date().toISOString(),
          },
          {
            id: 104,
            workspace_id: 'kalamarket',
            title: 'توقف موقت ادست‌های کم‌بازده تا پایداری کامل درگاه پرداخت',
            description: 'انتقال ۳۰٪ بودجه تبلیغات کلیکی وب‌سایت به دایرکت اینستاگرام تا زمان پایداری صفحه تسویه.',
            rationale: 'بازگشت هزینه تبلیغات (ROAS) به ۳.۱x کاهش یافته چون ترافیک پولی به درگاه خراب هدایت می‌شود.',
            category: 'مارکتینگ',
            metric_key: 'roas',
            evidence_badge: 'منبع: بازگشت هزینه تبلیغات • انحراف: ۲۶.۲٪- • Z-Score: -2.18',
            financial_impact_toman: 6500000,
            impact_score: 7.2,
            urgency_score: 7.4,
            priority_score: 73,
            priority_label: 'HIGH',
            priority_label_fa: 'بالا',
            estimated_minutes: 20,
            assignee_name: 'سارا احمدی',
            assignee_role: 'مدیر فروش و مارکتینگ',
            draft_messages: {
              formal:
                'سرکار خانم احمدی، تا زمان تایید پایداری درگاه پرداخت وب‌سایت، لطفاً بودجه کمپین‌های کلیکی را موقتاً کاهش داده یا به کانال اینستاگرام هدایت فرمایید تا از افت بیشتر ROAS جلوگیری شود.',
              friendly:
                'سلام سارا جان، تا امیر مشکل درگاه سایت رو کامل اوکی کنه، بهتره تبلیغات امروز رو یه کم سبک کنیم یا بفرستیم سمت دایرکت اینستاگرام که بودجه‌مون نسوزه.',
              firm:
                'خانم احمدی، برای جلوگیری از هدررفت بودجه تبلیغات، لطفاً همین الان کمپین‌های مستقیم به صفحه چک‌اوت سایت را متوقف کنید و پس از تایید فنی مجدداً فعال نمایید.',
            },
            status: 'SUGGESTED',
            source: 'AI_ANOMALY',
            created_at: new Date().toISOString(),
          },
        ],
        team_notes: [
          {
            id: 1,
            sender: 'امیر کریمی (مدیر فنی)',
            channel: 'تلگرام',
            content: 'از دیشب ساعت ۲۳ روی درگاه اصلی پرداخت خطای متناوب ۵۰۴ داریم و حدود ۴۰ درصد درخواست‌های پرداخت تایم‌اوت می‌شن.',
            created_at: 'امروز ۰۸:۴۵',
          },
          {
            id: 2,
            sender: 'مهدی رضایی (مسئول انبار)',
            channel: 'واتساپ',
            content: 'تأمین‌کننده اصلی هندزفری Pro و پاوربانک ۲۰ هزار اعلام کرد بار جدیدش ۴ روز دیرتر می‌رسه؛ موجودی انبار زیر ۱۰ عدده.',
            created_at: 'امروز ۰۹:۱۰',
          },
          {
            id: 3,
            sender: 'نگین حسینی (سرپرست پشتیبانی)',
            channel: 'بله',
            content: 'امروز صبح ۱۹ تیکت جدید باز شده که بیشترشون مشتری‌هایی هستن که پول از حسابشون کم شده یا درگاه براشون باز نشده.',
            created_at: 'امروز ۰۹:۳۰',
          },
        ],
        reports: [],
        chatHistory: [],
      },
      rayapars: {
        id: 'rayapars',
        slug: 'rayapars',
        name: 'شرکت نرم‌افزاری رایاپارس (B2B)',
        industry: 'b2b_saas',
        currency: 'تومان',
        data_quality_score: 92,
        iran_weekend_aware: true,
        privacy_masking: true,
        anomaly_sensitivity: 1.8,
        ai_model: 'gpt-4o-mini',
        team_members: [
          { name: 'آرش نوری', role: 'مدیر فروش B2B' },
          { name: 'پریسا شریفی', role: 'مدیر مالی' },
          { name: 'کیانوش راد', role: 'معمار راهکار فنی' },
        ],
        rawMetrics: rayaparsMetrics,
        brief: {
          id: 2,
          headline: 'جهش مطالبات معوقه به ۴۶۰ میلیون تومان و توقف ۳ قرارداد کلیدی در تاییدیه فنی',
          highlights: [
            'ورودی سرنخ‌های واجد شرایط هفتگی با رشد +۲۹٪ به ۳۱ سرنخ رسید (نتیجه وبینار مالی).',
            'نرخ تمدید اشتراک سالانه در سطح عالی ۹۳.۵٪ تثبیت شده است.',
          ],
          risks: [
            'افزایش مطالبات معوق بیش از ۳۰ روز به ۴۶۰ میلیون تومان که نقدینگی پایان ماه را تهدید می‌کند.',
            'طولانی‌شدن چرخه فروش از ۲۱ به ۳۳ روز به دلیل تاخیر در ارسال مستندات امنیت داده.',
          ],
          focus_of_day: 'تماس مدیریتی با ۴ مشتری دارای فاکتور معوق و برگزاری جلسه رفع ابهام فنی ۳ قرارداد راکد.',
          generated_by: 'FALLBACK',
          whatsapp_text:
            '📊 خلاصه صبحگاهی رایاپارس (۱۰ دی ۱۴۰۵)\n• خبر خوب: رشد ۲۹٪ سرنخ‌های واجد شرایط\n• ریسک اصلی: ۴۶۰ میلیون تومان فاکتور معوقه + ۳ قرارداد متوقف در تاییدیه فنی\n• اقدام امروز: وصول مطالبات ۴ مشتری کلیدی + ارسال بسته امنیتی قراردادها.',
          created_at: new Date().toISOString(),
        },
        actions: [
          {
            id: 201,
            workspace_id: 'rayapars',
            title: 'پیگیری وصول ۴ فاکتور معوقه بالای ۳۰ روز (۴۶۰ میلیون تومان)',
            description: 'هماهنگی مالی و ارسال زمان‌بندی تسویه مرحله‌ای برای ۴ مشتری سازمانی.',
            rationale: 'مطالبات معوقه بیش از ۲ برابر میانگین نرمال شده و روی نقدینگی پرداخت حقوق اثر می‌گذارد.',
            category: 'مالی و نقدینگی',
            metric_key: 'overdue_invoices',
            evidence_badge: 'منبع: فاکتورهای معوقه • انحراف: +۱۱۹٪ • Z-Score: +3.12',
            financial_impact_toman: 460000000,
            impact_score: 9.5,
            urgency_score: 9.2,
            priority_score: 94,
            priority_label: 'URGENT',
            priority_label_fa: 'فوری',
            estimated_minutes: 60,
            assignee_name: 'پریسا شریفی',
            assignee_role: 'مدیر مالی',
            draft_messages: {
              formal: 'سرکار خانم شریفی، لطفاً لیست ۴ فاکتور معوقه بالای ۳۰ روز را اولویت‌بندی کرده و تا پایان امروز پیگیری تلفنی و ارسال اخطاریه محترمانه تسویه را انجام دهید.',
              friendly: 'سلام پریسا جان، آمار مطالبات این هفته رفته روی ۴۶۰ میلیون. لطفاً یه تماس با مدیران مالی اون ۴ شرکت بگیر ببینیم چقدرش همین هفته قابل وصوله.',
              firm: 'خانم شریفی، وصول حداقل ۵۰٪ از مطالبات معوقه در این هفته حیاتی است. لطفاً گزارش دقیق تعهد پرداخت هر ۴ مشتری را تا ساعت ۱۶ ارسال کنید.',
            },
            status: 'SUGGESTED',
            source: 'AI_ANOMALY',
            created_at: new Date().toISOString(),
          },
          {
            id: 202,
            workspace_id: 'rayapars',
            title: 'ارسال چک‌لیست امنیتی و رفع انسداد ۳ قرارداد متوقف در مرحله فنی',
            description: 'برگزاری جلسه کوتاه ۳۰ دقیقه‌ای با تیم IT مشتریان برای نهایی‌کردن قراردادهای ۶۴۰ میلیونی.',
            rationale: 'زمان بستن قرارداد به ۳۳ روز افزایش یافته و ۶۴۰ میلیون تومان در این گلوگاه گیر کرده است.',
            category: 'فروش سازمانی',
            metric_key: 'mrr_pipeline',
            evidence_badge: 'منبع: ارزش قیف فروش فعال • انحراف: ۲۱.۱٪- • Z-Score: -2.42',
            financial_impact_toman: 640000000,
            impact_score: 9.0,
            urgency_score: 8.4,
            priority_score: 87,
            priority_label: 'URGENT',
            priority_label_fa: 'فوری',
            estimated_minutes: 45,
            assignee_name: 'کیانوش راد',
            assignee_role: 'معمار راهکار فنی',
            draft_messages: {
              formal: 'مهندس راد، ۳ قرارداد مهم به ارزش ۶۴۰ میلیون تومان در مرحله تاییدیه فنی متوقف شده‌اند. لطفاً مستندات امنیتی مورد نیاز را امروز آماده و جلسه نهایی را ست فرمایید.',
              friendly: 'سلام کیانوش جان، برای آزاد شدن اون ۳ قرارداد بزرگ فقط پاسخ امنیتی تیم فنی مونده. ممنون می‌شم امروز اولویتش بدی.',
              firm: 'آقای راد، توقف ۱۲ روزه در مرحله فنی قابل قبول نیست. لطفاً تا فردا ظهر پاسخ فنی هر ۳ مشتری ارسال شود.',
            },
            status: 'APPROVED',
            source: 'AI_ANOMALY',
            created_at: new Date().toISOString(),
          },
        ],
        team_notes: [
          {
            id: 11,
            sender: 'آرش نوری (مدیر فروش B2B)',
            channel: 'تلگرام',
            content: '۳ تا از مشتری‌های بزرگ منتظر پاسخ مستندات امنیت سرور و ایزوله‌سازی داده از تیم فنی ما هستند و قراردادها قفل شده.',
            created_at: 'امروز ۰۹:۲۰',
          },
        ],
        reports: [],
        chatHistory: [],
      },
      cafedidar: {
        id: 'cafedidar',
        slug: 'cafedidar',
        name: 'کافه زنجیره‌ای دیدار (۳ شعبه)',
        industry: 'food_beverage',
        currency: 'تومان',
        data_quality_score: 94,
        iran_weekend_aware: true,
        privacy_masking: true,
        anomaly_sensitivity: 1.8,
        ai_model: 'gpt-4o-mini',
        team_members: [
          { name: 'سعید مرادی', role: 'سرپرست شعب' },
          { name: 'فرناز قاسمی', role: 'مسئول خرید و تدارکات' },
          { name: 'حسین طاهری', role: 'تکنسین تجهیزات' },
        ],
        rawMetrics: cafedidarMetrics,
        brief: {
          id: 3,
          headline: 'افت ۴۹٪ فروش شعبه سعادت‌آباد به دلیل خرابی اسپرسوساز و رشد ضایعات در شعبه جردن',
          highlights: [
            'میانگین هر فاکتور با استقبال از منوی صبحانه جدید ۱۲٪ رشد کرده و به ۳۵۵ هزار تومان رسیده است.',
            'شعبه ونک با رشد +۲.۴٪ بهترین عملکرد امروز را ثبت کرد.',
          ],
          risks: [
            'خرابی دستگاه اسپرسو شعبه سعادت‌آباد باعث افت ۲۲٪ کل فروش زنجیره و افت رضایت مشتریان به ۸۳٪ شد.',
            'ضایعات مواد اولیه به ۷.۸٪ (بیش از ۲ برابر سقف مجاز ۳.۵٪) رسیده است.',
          ],
          focus_of_day: 'تعمیر فوری اسپرسوساز سعادت‌آباد و اصلاح فرمول سفارش روزانه شیر و کیک در شعبه جردن.',
          generated_by: 'FALLBACK',
          whatsapp_text:
            '📊 خلاصه صبحگاهی کافه دیدار (۱۰ دی ۱۴۰۵)\n• خبر خوب: رشد ۱۲٪ میانگین فاکتور\n• بحران: خرابی اسپرسوساز سعادت‌آباد + افزایش ضایعات جردن به ۷.۸٪\n• اقدام امروز: اعزام فوری تکنسین + بازنگری سفارش روزانه مواد فاسدشدنی.',
          created_at: new Date().toISOString(),
        },
        actions: [
          {
            id: 301,
            workspace_id: 'cafedidar',
            title: 'اعزام فوری تکنسین و جایگزینی پمپ اسپرسوساز شعبه سعادت‌آباد',
            description: 'بازگرداندن ظرفیت کامل سرو قهوه پیش از پیک عصرگاهی برای جبران افت فروش شعبه.',
            rationale: '۴۹.۵٪ افت فروش شعبه سعادت‌آباد و صف ۲۰ دقیقه‌ای مستقیماً ناشی از از کار افتادن یک گروپ دستگاه است.',
            category: 'عملیات شعب',
            metric_key: 'branch_sales',
            evidence_badge: 'منبع: فروش روزانه ۳ شعبه • انحراف: ۲۲٪- • Z-Score: -2.61',
            financial_impact_toman: 14500000,
            impact_score: 9.2,
            urgency_score: 9.6,
            priority_score: 94,
            priority_label: 'URGENT',
            priority_label_fa: 'فوری',
            estimated_minutes: 60,
            assignee_name: 'حسین طاهری',
            assignee_role: 'تکنسین تجهیزات',
            draft_messages: {
              formal: 'آقای طاهری، با توجه به افت ۴۹ درصدی فروش شعبه سعادت‌آباد ناشی از نقص دستگاه اسپرسو، لطفاً امروز پیش از ساعت ۱۴ نسبت به تعمیر یا تعویض قطعه اقدام فرمایید.',
              friendly: 'سلام حسین جان، اسپرسوساز سعادت‌آباد امروز کل شیفت صبح رو معطل کرده. بی‌زحمت سریع خودتو برسون که پیک عصر رو از دست ندیم.',
              firm: 'آقای طاهری، دستگاه سعادت‌آباد باید قبل از پیک ساعت ۱۶ کاملاً عملیاتی شود. لطفاً زمان دقیق حضور در شعبه را اعلام کنید.',
            },
            status: 'SUGGESTED',
            source: 'AI_ANOMALY',
            created_at: new Date().toISOString(),
          },
          {
            id: 302,
            workspace_id: 'cafedidar',
            title: 'کاهش ۲۵٪ سفارش روزانه شیر و کیک شعبه جردن تا رسیدن ضایعات به زیر ۳.۵٪',
            description: 'تنظیم سقف سفارش بر اساس میانگین فروش روزهای وسط هفته (شنبه تا چهارشنبه).',
            rationale: 'ضایعات به ۷.۸٪ رسیده و سود عملیاتی شعبه جردن را می‌خورد.',
            category: 'تدارکات و کنترل هزینه',
            metric_key: 'waste_rate',
            evidence_badge: 'منبع: نرخ ضایعات مواد اولیه • انحراف: +۱۱۶٪ • Z-Score: +2.94',
            financial_impact_toman: 4800000,
            impact_score: 8.0,
            urgency_score: 8.1,
            priority_score: 80,
            priority_label: 'URGENT',
            priority_label_fa: 'فوری',
            estimated_minutes: 25,
            assignee_name: 'فرناز قاسمی',
            assignee_role: 'مسئول خرید و تدارکات',
            draft_messages: {
              formal: 'سرکار خانم قاسمی، با توجه به افزایش ضایعات شعبه جردن به ۷.۸ درصد، لطفاً سفارش روزانه شیر و کیک این شعبه را برای روزهای کاری ۲۵ درصد تعدیل فرمایید.',
              friendly: 'سلام فرناز جان، ضایعات شعبه جردن این دو روز خیلی بالا رفته. لطفاً از فردا سفارش روزانه‌شون رو بر اساس الگوی وسط هفته یه کم کمتر ببند.',
              firm: 'خانم قاسمی، سقف ضایعات مجاز ۳.۵٪ است. لطفاً لیست سفارش فردای شعبه جردن را اصلاح کرده و قبل از ثبت ارسال کنید.',
            },
            status: 'SUGGESTED',
            source: 'AI_ANOMALY',
            created_at: new Date().toISOString(),
          },
        ],
        team_notes: [
          {
            id: 21,
            sender: 'سعید مرادی (سرپرست شعب)',
            channel: 'واتساپ',
            content: 'پمپ دستگاه اسپرسو شعبه سعادت‌آباد صبح از کار افتاد و مجبور شدیم فقط با یک گروپ کار کنیم؛ صف طولانی شد و مشتری‌ها برگشتن.',
            created_at: 'امروز ۱۰:۰۵',
          },
        ],
        reports: [],
        chatHistory: [],
      },
    },
  }
}

let state = buildInitialState()
let nextId = 500

function getWs(workspaceId) {
  const id = workspaceId || state.activeWorkspaceId
  return state.workspaces[id] || state.workspaces[state.activeWorkspaceId]
}

function computeEvaluatedMetrics(ws) {
  return ws.rawMetrics.map((m) =>
    evaluateMetric(m, ws.iran_weekend_aware, ws.anomaly_sensitivity)
  )
}

function computeHealth(ws, evaluatedMetrics) {
  const metrics = evaluatedMetrics || computeEvaluatedMetrics(ws)
  const criticalCount = metrics.filter((m) => m.status === 'CRITICAL').length
  const warningCount = metrics.filter((m) => m.status === 'WARNING').length
  const completedUrgent = ws.actions.filter(
    (a) => a.status === 'DONE' && (a.priority_label === 'URGENT' || a.priority_label === 'HIGH')
  ).length

  const rawScore = 100 - criticalCount * 16 - warningCount * 7 + completedUrgent * 4
  const score = Math.max(15, Math.min(100, Math.round(rawScore)))

  let status = 'HEALTHY'
  let statusFa = 'پایدار و سالم'
  if (score < 55) {
    status = 'CRITICAL'
    statusFa = 'وضعیت بحرانی'
  } else if (score < 78) {
    status = 'ATTENTION'
    statusFa = 'نیازمند توجه'
  }

  return {
    score,
    status,
    status_fa: statusFa,
    critical_count: criticalCount,
    warning_count: warningCount,
    completed_urgent_today: completedUrgent,
  }
}

function priorityLabelFromScore(score) {
  if (score >= 80) return { label: 'URGENT', fa: 'فوری' }
  if (score >= 65) return { label: 'HIGH', fa: 'بالا' }
  if (score >= 45) return { label: 'MEDIUM', fa: 'متوسط' }
  return { label: 'LOW', fa: 'کم' }
}

function maskPii(text, ws) {
  let masked = text
  const entities = []
  const orgToken = '[ORG_1]'
  if (masked.includes(ws.name)) {
    masked = masked.split(ws.name).join(orgToken)
    entities.push({ type: 'سازمان', original: ws.name, token: orgToken })
  }
  const shortOrg = ws.name.split(' ').slice(-1)[0]
  if (shortOrg && shortOrg.length > 3 && masked.includes(shortOrg)) {
    masked = masked.split(shortOrg).join(orgToken)
    if (!entities.some((e) => e.token === orgToken)) {
      entities.push({ type: 'سازمان', original: shortOrg, token: orgToken })
    }
  }
  ;(ws.team_members || []).forEach((m, idx) => {
    const token = `[MEMBER_${idx + 1}]`
    if (masked.includes(m.name)) {
      masked = masked.split(m.name).join(token)
      entities.push({ type: 'نام فرد', original: m.name, token })
    }
  })
  const phoneRegex = /09\d{9}|۰۹[۰-۹]{9}/g
  let pIdx = 1
  masked = masked.replace(phoneRegex, (match) => {
    const token = `[PHONE_${pIdx++}]`
    entities.push({ type: 'شماره تماس', original: match, token })
    return token
  })
  return { masked, entities }
}

export const demoFallback = {
  getWorkspaces() {
    const list = Object.values(state.workspaces).map((w) => ({
      id: w.id,
      slug: w.slug,
      name: w.name,
      industry: w.industry,
      currency: w.currency,
      data_quality_score: w.data_quality_score,
      iran_weekend_aware: w.iran_weekend_aware,
      privacy_masking: w.privacy_masking,
      anomaly_sensitivity: w.anomaly_sensitivity,
      team_members: w.team_members,
    }))
    return { active_workspace_id: state.activeWorkspaceId, workspaces: list }
  },

  switchWorkspace(workspaceId) {
    const found =
      state.workspaces[workspaceId] ||
      Object.values(state.workspaces).find((w) => w.slug === workspaceId)
    if (!found) throw new Error('فضای کاری مورد نظر یافت نشد.')
    state.activeWorkspaceId = found.id
    return { ok: true, workspace: this.getWorkspaces().workspaces.find((w) => w.id === found.id) }
  },

  getOverview(workspaceId) {
    const ws = getWs(workspaceId)
    const evaluated = computeEvaluatedMetrics(ws)
    const health = computeHealth(ws, evaluated)
    const topAnomalies = evaluated
      .flatMap((m) => m.anomalies.slice(-1))
      .sort((a, b) => Math.abs(b.z_score) - Math.abs(a.z_score))
      .slice(0, 4)

    const topActions = [...ws.actions]
      .filter((a) => a.status !== 'DISMISSED')
      .sort((a, b) => {
        if (a.status === 'DONE' && b.status !== 'DONE') return 1
        if (a.status !== 'DONE' && b.status === 'DONE') return -1
        return b.priority_score - a.priority_score
      })
      .slice(0, 4)

    return {
      workspace: {
        id: ws.id,
        slug: ws.slug,
        name: ws.name,
        industry: ws.industry,
        currency: ws.currency,
        data_quality_score: ws.data_quality_score,
        iran_weekend_aware: ws.iran_weekend_aware,
        privacy_masking: ws.privacy_masking,
        anomaly_sensitivity: ws.anomaly_sensitivity,
      },
      today_jalali: '۱۰ دی ۱۴۰۵',
      ai_status: {
        mode: 'mock-fallback',
        model: ws.ai_model || 'gpt-4o-mini',
        has_api_key: false,
      },
      health,
      brief: ws.brief,
      kpis: evaluated.map(({ points: _pts, anomalies: _an, ...k }) => k),
      top_anomalies: topAnomalies,
      top_actions: topActions,
      team_notes: ws.team_notes,
    }
  },

  generateBriefing(workspaceId) {
    const ws = getWs(workspaceId)
    const evaluated = computeEvaluatedMetrics(ws)
    const health = computeHealth(ws, evaluated)
    const criticals = evaluated.filter((m) => m.status === 'CRITICAL' || m.status === 'WARNING')
    const latestNote = ws.team_notes[0]
    ws.brief = {
      ...ws.brief,
      id: ++nextId,
      headline:
        criticals.length > 0
          ? `بروزرسانی زنده: ${toFaDigits(criticals.length)} شاخص کلیدی خارج از باند نرمال — ${criticals[0].title} (${toFaDigits(Math.abs(criticals[0].change_percent))}٪${criticals[0].change_percent < 0 ? '-' : '+'})`
          : `وضعیت پایدار در ${ws.name} — تمام شاخص‌ها در محدوده مطلوب هستند`,
      risks:
        criticals.length > 0
          ? criticals.slice(0, 3).map((m) => `${m.title}: ${m.formatted_value} (${m.why_short})`)
          : ['در حال حاضر ناهنجاری بحرانی ثبت نشده است.'],
      focus_of_day: latestNote
        ? `تطبیق یافته با پیام ${latestNote.sender}: پیگیری فوری «${latestNote.content.slice(0, 75)}...»`
        : ws.brief.focus_of_day,
      generated_by: 'FALLBACK',
      whatsapp_text: `📊 خلاصه مدیریتی ${ws.name} (۱۰ دی ۱۴۰۵)\n• سلامت کسب‌وکار: ${toFaDigits(health.score)}/۱۰۰ (${health.status_fa})\n• ناهنجاری‌های فعال: ${toFaDigits(criticals.length)} مورد\n• تمرکز اصلی: ${ws.brief.focus_of_day}`,
      created_at: new Date().toISOString(),
    }
    return {
      brief: ws.brief,
      new_actions_count: 0,
      mode: 'mock-fallback',
      privacy_masked: ws.privacy_masking,
    }
  },

  getMetrics(workspaceId) {
    const ws = getWs(workspaceId)
    const evaluated = computeEvaluatedMetrics(ws)
    return {
      workspace_id: ws.id,
      iran_weekend_aware: ws.iran_weekend_aware,
      anomaly_sensitivity: ws.anomaly_sensitivity,
      metrics: evaluated,
    }
  },

  simulateAnomaly({ workspace_id, metric_key, drop_percent = 30 }) {
    const ws = getWs(workspace_id)
    const metric =
      ws.rawMetrics.find((m) => m.key === metric_key) || ws.rawMetrics[0]
    const lastIdx = metric.points.length - 1
    const baseVal = metric.points[lastIdx - 2]?.value || metric.points[lastIdx].value
    const factor = metric.direction === 'UP_IS_GOOD' ? 1 - drop_percent / 100 : 1 + drop_percent / 100
    let newVal = baseVal * factor
    if (metric.unit === 'تومان') newVal = Math.max(0, Math.round(newVal / 100000) * 100000)
    else if (metric.unit === '٪' || metric.unit === 'x') newVal = Math.max(0.2, Number(newVal.toFixed(2)))
    else newVal = Math.max(1, Math.round(newVal))

    metric.points[lastIdx] = {
      ...metric.points[lastIdx],
      value: newVal,
    }
    metric.why_short = `بحران تزریق‌شده دمو: انحراف ناگهانی ${toFaDigits(drop_percent)}٪ نسبت به روند معمول در تاریخ ۱۰ دی.`

    const evaluated = computeEvaluatedMetrics(ws)
    const targetEval = evaluated.find((m) => m.key === metric.key)
    const newAction = {
      id: ++nextId,
      workspace_id: ws.id,
      title: `واکنش اضطراری به انحراف شدید «${metric.title}» (${toFaDigits(drop_percent)}٪)`,
      description: `موتور ریاضی انحراف ناگهانی با Z-Score برابر ${targetEval.z_score} را شناسایی کرد. بررسی فوری علت و اجرای برنامه جبرانی ضروری است.`,
      rationale: targetEval.why_short,
      category: 'واکنش بحران',
      metric_key: metric.key,
      evidence_badge: targetEval.evidence_badge,
      financial_impact_toman: metric.unit === 'تومان' ? Math.round(Math.abs(baseVal - newVal)) : 15000000,
      impact_score: 9.4,
      urgency_score: 9.6,
      priority_score: 95,
      priority_label: 'URGENT',
      priority_label_fa: 'فوری',
      estimated_minutes: 30,
      assignee_name: ws.team_members?.[0]?.name || 'مدیر عملیات',
      assignee_role: ws.team_members?.[0]?.role || 'مسئول پیگیری',
      draft_messages: {
        formal: `با سلام، ناهنجاری بحرانی در شاخص «${metric.title}» (انحراف ${toFaDigits(drop_percent)}٪) توسط سامانه پایش ثبت شد. لطفاً گزارش علت و برنامه جبرانی را ظرف ۱ ساعت ارسال فرمایید.`,
        friendly: `سلام عزیز، یه افت ناگهانی روی «${metric.title}» افتاده (${toFaDigits(drop_percent)}٪). می‌شه سریع بررسی کنی ببینی ریشه‌ش چیه و بهم خبر بدی؟`,
        firm: `اولویت فوری: شاخص «${metric.title}» دچار انحراف ${toFaDigits(drop_percent)}٪ شده است. لطفاً تمام کارهای فرعی را متوقف کرده و ظرف ۳۰ دقیقه علت و راهکار را گزارش دهید.`,
      },
      status: 'SUGGESTED',
      source: 'SIMULATED_ANOMALY',
      created_at: new Date().toISOString(),
    }
    ws.actions.unshift(newAction)
    const health = computeHealth(ws, evaluated)

    return {
      ok: true,
      anomaly: targetEval.anomalies[targetEval.anomalies.length - 1] || {
        metric_key: metric.key,
        metric_title: metric.title,
        z_score: targetEval.z_score,
        change_percent: targetEval.change_percent,
      },
      created_action: newAction,
      health,
    }
  },

  resetScenario(workspaceId) {
    const fresh = buildInitialState()
    const id = workspaceId || state.activeWorkspaceId
    if (fresh.workspaces[id]) {
      state.workspaces[id] = fresh.workspaces[id]
    }
    return { ok: true, workspace_id: id }
  },

  getActions(workspaceId, filters = {}) {
    const ws = getWs(workspaceId)
    let list = [...ws.actions]
    if (filters.status && filters.status !== 'ALL') {
      list = list.filter((a) => a.status === filters.status)
    }
    if (filters.priority && filters.priority !== 'ALL') {
      list = list.filter((a) => a.priority_label === filters.priority)
    }
    list.sort((a, b) => b.priority_score - a.priority_score)
    return { actions: list, health: computeHealth(ws) }
  },

  createAction(payload) {
    const ws = getWs(payload.workspace_id)
    const impact = Number(payload.impact_score || 7.5)
    const urgency = Number(payload.urgency_score || 8.0)
    const score = Math.round((0.55 * impact + 0.45 * urgency) * 10)
    const prio = priorityLabelFromScore(score)
    const draft =
      payload.draft_message ||
      `سلام ${payload.assignee_name || 'همکار گرامی'}، لطفاً اقدام «${payload.title}» را در اولویت امروز قرار داده و نتیجه را اطلاع دهید.`

    const item = {
      id: ++nextId,
      workspace_id: ws.id,
      title: payload.title,
      description: payload.description || '',
      rationale: payload.rationale || 'ثبت‌شده توسط مدیر در مرکز فرماندهی',
      category: payload.category || 'عملیات',
      metric_key: payload.metric_key || null,
      evidence_badge: payload.evidence_badge || 'منبع: اقدام ثبت‌شده در مرکز فرماندهی',
      financial_impact_toman: Number(payload.financial_impact_toman || 0),
      impact_score: impact,
      urgency_score: urgency,
      priority_score: score,
      priority_label: prio.label,
      priority_label_fa: prio.fa,
      estimated_minutes: Number(payload.estimated_minutes || 30),
      assignee_name: payload.assignee_name || ws.team_members?.[0]?.name || 'مسئول تیم',
      assignee_role: payload.assignee_role || ws.team_members?.[0]?.role || 'عملیات',
      draft_messages: {
        formal: draft,
        friendly: `سلام ${payload.assignee_name || 'عزیز'}، لطفاً روی «${payload.title}» یه نگاه بنداز و خبرش رو بهم بده. ممنون!`,
        firm: `${payload.assignee_name || 'همکار گرامی'}، انجام «${payload.title}» اولویت فوری امروز است؛ لطفاً گزارش تکمیل را تا پایان امروز ارسال کنید.`,
      },
      status: 'APPROVED',
      source: 'MANUAL',
      created_at: new Date().toISOString(),
    }
    ws.actions.unshift(item)
    return { action: item, health: computeHealth(ws) }
  },

  updateAction(id, patch) {
    const ws = Object.values(state.workspaces).find((w) =>
      w.actions.some((a) => String(a.id) === String(id))
    )
    if (!ws) throw new Error('اقدام مورد نظر پیدا نشد.')
    const action = ws.actions.find((a) => String(a.id) === String(id))
    Object.assign(action, patch)
    if (patch.impact_score !== undefined || patch.urgency_score !== undefined) {
      const score = Math.round((0.55 * action.impact_score + 0.45 * action.urgency_score) * 10)
      const prio = priorityLabelFromScore(score)
      action.priority_score = score
      action.priority_label = prio.label
      action.priority_label_fa = prio.fa
    }
    return { action, health: computeHealth(ws) }
  },

  reprioritizeActions(workspaceId) {
    const ws = getWs(workspaceId)
    const evaluated = computeEvaluatedMetrics(ws)
    const criticalKeys = new Set(evaluated.filter((m) => m.status === 'CRITICAL').map((m) => m.key))
    ws.actions.forEach((a) => {
      if (a.metric_key && criticalKeys.has(a.metric_key) && a.status !== 'DONE') {
        a.urgency_score = Math.min(10, Number((a.urgency_score + 0.4).toFixed(1)))
      }
      const score = Math.round((0.55 * a.impact_score + 0.45 * a.urgency_score) * 10)
      const prio = priorityLabelFromScore(score)
      a.priority_score = score
      a.priority_label = prio.label
      a.priority_label_fa = prio.fa
    })
    ws.actions.sort((a, b) => b.priority_score - a.priority_score)
    return { actions: ws.actions, updated_count: ws.actions.length }
  },

  getTeamNotes(workspaceId) {
    const ws = getWs(workspaceId)
    return { notes: ws.team_notes }
  },

  correlateContext({ workspace_id, sender, channel, raw_messages }) {
    const ws = getWs(workspace_id)
    const lines = raw_messages
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean)

    const savedNotes = lines.map((line) => ({
      id: ++nextId,
      sender: sender || 'اعضای تیم',
      channel: channel || 'تلگرام',
      content: line,
      created_at: 'هم‌اکنون',
    }))
    ws.team_notes = [...savedNotes, ...ws.team_notes].slice(0, 12)

    const evaluated = computeEvaluatedMetrics(ws)
    const correlations = []

    const rules = [
      {
        keywords: ['تیکت', 'پشتیبانی', 'پاسخ', 'صف', 'اسپرسو', 'دستگاه', 'شعبه'],
        preferredKeys: ['support_response_min', 'branch_sales', 'csat_score'],
        insight:
          'انباشت گزارش‌های عملیاتی/پشتیبانی مستقیماً روی افت کیفیت سرویس و افزایش زمان پاسخگویی اثر گذاشته است.',
        actionTitle: 'تشکیل شیفت ضربتی برای تخلیه صف مشتریان و رفع گلوگاه عملیاتی',
      },
      {
        keywords: ['انبار', 'موجودی', 'تأمین', 'تامین', 'کالا', 'ناموجود', 'هندزفری', 'پاوربانک', 'شیر', 'کیک', 'ضایعات'],
        preferredKeys: ['stockout_risk_count', 'waste_rate', 'revenue'],
        insight:
          'گزارش تیم انبار/تدارکات دقیقاً با ناهنجاری موجودی هم‌راستاست و در صورت عدم اقدام، تا ۳ روز آینده ۳۵٪ درآمد روزانه را تهدید می‌کند.',
        actionTitle: 'تأمین اضطراری کالاهای بحرانی از تأمین‌کننده پشتیبان',
      },
      {
        keywords: ['درگاه', 'پرداخت', 'سایت', '۵۰۴', '504', 'تایم‌اوت', 'چک‌اوت', 'بانک'],
        preferredKeys: ['conversion_rate', 'revenue'],
        insight:
          'خطای گزارش‌شده در درگاه پرداخت، علت مستقیم سقوط هم‌زمان نرخ تبدیل وب‌سایت و فروش روزانه است (کانال اینستاگرام بدون تغییر مانده).',
        actionTitle: 'تست و فعال‌سازی درگاه پرداخت دوم و اطلاع‌رسانی به سبدهای رهاشده',
      },
      {
        keywords: ['فاکتور', 'معوق', 'قرارداد', 'امنیت', 'فنی', 'مالی', 'پرداختی'],
        preferredKeys: ['overdue_invoices', 'mrr_pipeline', 'deal_cycle_days'],
        insight:
          'توقف ارتباطی گزارش‌شده توسط تیم، مستقیماً باعث قفل‌شدن جریان نقدی و طولانی‌شدن چرخه فروش شده است.',
        actionTitle: 'برگزاری جلسه رفع انسداد قراردادها و وصول مطالبات فوری',
      },
    ]

    lines.forEach((line) => {
      const matchedRule = rules.find((r) => r.keywords.some((kw) => line.includes(kw)))
      let targetMetric = null
      if (matchedRule) {
        targetMetric =
          evaluated.find((m) => matchedRule.preferredKeys.includes(m.key)) ||
          evaluated.find((m) => m.status === 'CRITICAL' || m.status === 'WARNING') ||
          evaluated[0]
      } else {
        targetMetric =
          evaluated.find((m) => m.status === 'CRITICAL' || m.status === 'WARNING') ||
          evaluated[0]
      }

      if (targetMetric) {
        correlations.push({
          kpi_key: targetMetric.key,
          kpi_title: targetMetric.title,
          metric_change_percent: targetMetric.change_percent,
          linked_message: line,
          root_cause_insight:
            matchedRule?.insight ||
            `این پیام تیمی با نوسان اخیر در شاخص «${targetMetric.title}» (${toFaDigits(targetMetric.change_percent)}٪) هم‌زمان است و می‌تواند سرنخ علت ریشه‌ای باشد.`,
          confidence: matchedRule ? 93 : 78,
          evidence_badge: `${targetMetric.evidence_badge} + پیام ${channel || 'تلگرام'}`,
          suggested_action: {
            title: matchedRule?.actionTitle || `بررسی ریشه ناهنجاری ${targetMetric.title}`,
            metric_key: targetMetric.key,
            impact_score: 9.0,
            urgency_score: 9.2,
            financial_impact_toman: 18000000,
            assignee_name: ws.team_members?.[0]?.name || 'مدیر عملیات',
            assignee_role: ws.team_members?.[0]?.role || 'عملیات',
          },
        })
      }
    })

    return {
      saved_notes: savedNotes,
      correlations,
      summary: `${toFaDigits(correlations.length)} پیوند علّی بین پیام‌های پراکنده تیم و ناهنجاری‌های عددی کسب‌وکار کشف شد.`,
      mode: 'mock-fallback',
    }
  },

  runSimulator({
    workspace_id,
    cost_shock_pct = 0,
    discount_pct = 0,
    ad_budget_change_pct = 0,
    conversion_boost_pct = 0,
    receivables_recovery_pct = 0,
  }) {
    const ws = getWs(workspace_id)
    const baseRev =
      ws.id === 'rayapars' ? 3200000000 : ws.id === 'cafedidar' ? 1980000000 : 2550000000
    const baseMarginRate = ws.id === 'rayapars' ? 0.42 : ws.id === 'cafedidar' ? 0.28 : 0.3
    const baseCost = Math.round(baseRev * (1 - baseMarginRate))
    const baseProfit = baseRev - baseCost
    const baseCashflow = Math.round(baseProfit * 0.82)

    const adDemandLift = (ad_budget_change_pct / 100) * 0.28
    const discountDemandLift = (discount_pct / 100) * 0.65
    const convLift = conversion_boost_pct / 100
    const netPriceFactor = 1 - discount_pct / 100

    const projectedRev = Math.max(
      0,
      Math.round(baseRev * (1 + adDemandLift + discountDemandLift + convLift) * netPriceFactor)
    )
    const adCostBase = Math.round(baseRev * 0.08)
    const variableCostBase = baseCost - adCostBase
    const volumeFactor = Math.max(0.5, 1 + adDemandLift + discountDemandLift + convLift)
    const projectedCost = Math.round(
      variableCostBase * volumeFactor * (1 + cost_shock_pct / 100) +
        adCostBase * (1 + ad_budget_change_pct / 100)
    )
    const projectedProfit = projectedRev - projectedCost
    const projectedMargin = projectedRev > 0 ? Number(((projectedProfit / projectedRev) * 100).toFixed(1)) : 0
    const receivablesBonus = Math.round((baseRev * 0.14) * (receivables_recovery_pct / 100))
    const projectedCashflow = Math.round(projectedProfit * 0.82 + receivablesBonus)

    const profitDiff = projectedProfit - baseProfit
    const marginDiff = Number((projectedMargin - baseMarginRate * 100).toFixed(1))

    let risk_level = 'LOW'
    if (projectedProfit < 0 || projectedMargin < 8) risk_level = 'CRITICAL'
    else if (profitDiff < -baseProfit * 0.2 || projectedMargin < 16) risk_level = 'HIGH'
    else if (profitDiff < 0) risk_level = 'MEDIUM'

    const weeks = ['هفته ۱', 'هفته ۲', 'هفته ۳', 'هفته ۴']
    const weights = [0.23, 0.25, 0.26, 0.26]
    const comparison_series = weeks.map((w, i) => ({
      week: w,
      baseline_profit: Math.round(baseProfit * weights[i]),
      projected_profit: Math.round(projectedProfit * weights[i]),
      baseline_revenue: Math.round(baseRev * weights[i]),
      projected_revenue: Math.round(projectedRev * weights[i]),
    }))

    const ai_summary =
      risk_level === 'CRITICAL' || risk_level === 'HIGH'
        ? `هشدار سودآوری: با تنظیمات فعلی (شوک هزینه ${toFaDigits(cost_shock_pct)}٪ و تخفیف ${toFaDigits(discount_pct)}٪)، سود خالص ماهانه ${formatToman(Math.abs(profitDiff), true)} افت می‌کند و حاشیه سود به ${toFaDigits(projectedMargin)}٪ می‌رسد. توصیه می‌شود تخفیف را به کالاهای پرحاشیه محدود کرده و بهبود نرخ تبدیل را جایگزین تخفیف عمومی کنید.`
        : profitDiff >= 0
        ? `سناریوی سودآور: ترکیب انتخابی باعث رشد ${formatToman(profitDiff, true)} در سود ماهانه و رسیدن نقدینگی ۳۰ روزه به ${formatToman(projectedCashflow, true)} می‌شود.`
        : `تغییر کنترل‌شده: سود خالص کاهش جزئی (${formatToman(Math.abs(profitDiff), true)}) دارد اما با افزایش ${toFaDigits(Math.max(10, Math.round(receivables_recovery_pct + 20)))}٪ وصول مطالبات یا +۸٪ بهبود نرخ تبدیل کاملاً قابل جبران است.`

    const rescue_plan = [
      {
        step: 1,
        title: cost_shock_pct > 10 ? 'تعدیل پلکانی قیمت کالاهای کم‌کشش (+۷٪)' : 'باندلینگ هوشمند برای افزایش میانگین سبد خرید',
        expected_impact: `+${formatToman(Math.round(baseRev * 0.045), true)} سود ماهانه`,
        urgency: 'فوری',
      },
      {
        step: 2,
        title: discount_pct > 12 ? 'جایگزینی تخفیف عمومی با کد تخفیف روی خرید بالای ۲ میلیون تومان' : 'رفع گلوگاه صفحه پرداخت برای افزایش +۱۰٪ نرخ تبدیل',
        expected_impact: `+${toFaDigits(4.2)} واحد درصد حاشیه سود`,
        urgency: 'بالا',
      },
      {
        step: 3,
        title: 'تخصیص مجدد بودجه تبلیغات به کانال با ROAS بالای ۴x و تسریع وصول مطالبات',
        expected_impact: `+${formatToman(Math.round(baseRev * 0.06), true)} نقدینگی ۳۰ روزه`,
        urgency: 'متوسط',
      },
    ]

    return {
      baseline: {
        monthly_revenue: baseRev,
        monthly_cost: baseCost,
        monthly_profit: baseProfit,
        profit_margin_pct: Number((baseMarginRate * 100).toFixed(1)),
        cashflow_30d: baseCashflow,
      },
      projected: {
        monthly_revenue: projectedRev,
        monthly_cost: projectedCost,
        monthly_profit: projectedProfit,
        profit_margin_pct: projectedMargin,
        cashflow_30d: projectedCashflow,
      },
      deltas: {
        revenue_diff: projectedRev - baseRev,
        profit_diff: profitDiff,
        margin_diff_pts: marginDiff,
        cashflow_diff: projectedCashflow - baseCashflow,
      },
      comparison_series,
      risk_level,
      ai_summary,
      rescue_plan,
      mode: 'mock-fallback',
    }
  },

  analystChat({ workspace_id, message, kpi_key }) {
    const ws = getWs(workspace_id)
    const evaluated = computeEvaluatedMetrics(ws)
    const target =
      (kpi_key && evaluated.find((m) => m.key === kpi_key)) ||
      evaluated.find((m) => message.includes(m.title)) ||
      evaluated.find((m) => m.status === 'CRITICAL') ||
      evaluated[0]

    const userMsg = { id: ++nextId, role: 'user', content: message, kpi_key, created_at: new Date().toISOString() }
    ws.chatHistory.push(userMsg)

    const answer = `بر اساس محاسبات قطعی موتور ریاضی روی داده‌های **${ws.name}**:\n\n- شاخص **${target.title}** هم‌اکنون در مقدار **${target.formatted_value}** قرار دارد (میانگین پایه روزهای مشابه: ${formatKpiValue(target.mean, target.unit)}).\n- میزان انحراف **${toFaDigits(Math.abs(target.change_percent))}٪${target.change_percent < 0 ? ' کاهش' : ' افزایش'}** با امتیاز آماری \`Z-Score = ${target.z_score}\` است.\n- **تحلیل ریشه:** ${target.why_short}\n\nپیشنهاد اجرایی این است که اقدام مرتبط را مستقیماً به صف اقدامات اضافه کرده و پیام آماده آن را برای مسئول مربوطه ارسال کنید.`

    const response = {
      answer,
      key_numbers: [
        { label: target.title, value: target.formatted_value },
        { label: 'میانگین پایه', value: formatKpiValue(target.mean, target.unit) },
        { label: 'انحراف', value: `${toFaDigits(Math.abs(target.change_percent))}٪${target.change_percent < 0 ? '-' : '+'}` },
        { label: 'Z-Score', value: String(target.z_score) },
      ],
      evidence_badges: [
        target.evidence_badge,
        ws.iran_weekend_aware ? 'تقویم کاری ایران (پنجشنبه/جمعه تفکیک‌شده)' : 'محاسبه بدون تفکیک آخر هفته',
      ],
      proposed_action: {
        title: `پیگیری و اصلاح انحراف شاخص «${target.title}»`,
        description: target.why_short,
        metric_key: target.key,
        impact_score: 8.8,
        urgency_score: 9.0,
        financial_impact_toman: 16000000,
        assignee_name: ws.team_members?.[0]?.name || 'مدیر عملیات',
        assignee_role: ws.team_members?.[0]?.role || 'عملیات',
      },
      mode: 'mock-fallback',
      privacy_masked: ws.privacy_masking,
    }

    ws.chatHistory.push({
      id: ++nextId,
      role: 'assistant',
      content: answer,
      ...response,
      created_at: new Date().toISOString(),
    })

    return response
  },

  getAnalystHistory(workspaceId) {
    const ws = getWs(workspaceId)
    return { messages: ws.chatHistory }
  },

  clearAnalystHistory(workspaceId) {
    const ws = getWs(workspaceId)
    ws.chatHistory = []
    return { ok: true }
  },

  getReports(workspaceId) {
    const ws = getWs(workspaceId)
    return { reports: ws.reports }
  },

  createReport({ workspace_id, period_type = 'DAILY' }) {
    const ws = getWs(workspace_id)
    const evaluated = computeEvaluatedMetrics(ws)
    const health = computeHealth(ws, evaluated)
    const periodMap = {
      DAILY: 'گزارش روزانه مدیریت',
      WEEKLY: 'گزارش هفتگی عملکرد',
      BOARD: 'گزارش خلاصه هیئت‌مدیره',
    }
    const label = periodMap[period_type] || periodMap.DAILY
    const report = {
      id: ++nextId,
      title: `${label} — ${ws.name}`,
      period_type,
      period_label_fa: label,
      generated_jalali: '۱۰ دی ۱۴۰۵',
      health_score: health.score,
      data_quality_score: ws.data_quality_score,
      executive_summary: ws.brief.headline,
      kpi_table: evaluated.map((m) => ({
        title: m.title,
        value: m.formatted_value,
        change: `${toFaDigits(Math.abs(m.change_percent))}٪${m.change_percent < 0 ? '-' : '+'}`,
        z_score: m.z_score,
        status: m.status,
      })),
      key_events: ws.brief.risks,
      approved_actions: ws.actions.filter((a) => a.status !== 'DISMISSED').slice(0, 4),
      outlook: ws.brief.focus_of_day,
      markdown: `# ${label} — ${ws.name}\n\n**تاریخ:** ۱۰ دی ۱۴۰۵ | **شاخص‌های کلیدی:** ${toFaDigits(health.score)}/۱۰۰ | **کیفیت داده:** ${toFaDigits(ws.data_quality_score)}/۱۰۰\n\n## خلاصه اجرایی\n${ws.brief.headline}\n\n## ریسک‌ها\n${ws.brief.risks.map((r) => `- ${r}`).join('\n')}\n\n## تمرکز امروز\n${ws.brief.focus_of_day}`,
      whatsapp_summary: ws.brief.whatsapp_text,
      created_at: new Date().toISOString(),
    }
    ws.reports.unshift(report)
    return report
  },

  getSettings(workspaceId) {
    const ws = getWs(workspaceId)
    return {
      workspace_id: ws.id,
      anomaly_sensitivity: ws.anomaly_sensitivity,
      iran_weekend_aware: ws.iran_weekend_aware,
      privacy_masking: ws.privacy_masking,
      ai_model: ws.ai_model || 'gpt-4o-mini',
    }
  },

  updateSettings(patch) {
    const ws = getWs(patch.workspace_id)
    if (patch.anomaly_sensitivity !== undefined) ws.anomaly_sensitivity = Number(patch.anomaly_sensitivity)
    if (patch.iran_weekend_aware !== undefined) ws.iran_weekend_aware = Boolean(patch.iran_weekend_aware)
    if (patch.privacy_masking !== undefined) ws.privacy_masking = Boolean(patch.privacy_masking)
    if (patch.ai_model !== undefined) ws.ai_model = patch.ai_model
    return this.getSettings(ws.id)
  },

  getPrivacyPreview(workspaceId) {
    const ws = getWs(workspaceId)
    const sampleMember = ws.team_members?.[0]?.name || 'امیر کریمی'
    const original_sample = `گزارش ${ws.name}: ${sampleMember} (شماره 09123456789) گزارش داد که در تاریخ ۱۰ دی افت ۲۸٪ فروش در درگاه پرداخت ثبت شده و ۴ کالای پرفروش در خطر اتمام موجودی هستند.`
    const { masked, entities } = ws.privacy_masking
      ? maskPii(original_sample, ws)
      : { masked: original_sample, entities: [] }
    return {
      privacy_masking: ws.privacy_masking,
      original_sample,
      masked_sample: masked,
      entities_masked: entities,
    }
  },

  async importData(file, workspaceName) {
    const text = file ? await file.text().catch(() => '') : ''
    const lines = text.split(/\r?\n/).filter((l) => l.trim())
    const totalRows = Math.max(lines.length - 1, 28)
    const persianDigitsCount = (text.match(/[۰-۹٠-٩]/g) || []).length || 18
    const ws = getWs()
    ws.data_quality_score = 86
    return {
      workspace: {
        id: ws.id,
        name: workspaceName || ws.name,
        data_quality_score: 86,
      },
      hygiene: {
        data_quality_score: 86,
        total_rows: totalRows,
        valid_rows: Math.max(totalRows - 3, 1),
        duplicate_rows_removed: 2,
        missing_cells_fixed: 3,
        persian_digits_normalized: persianDigitsCount,
        rial_to_toman_converted: true,
        outliers_flagged: [{ row: totalRows, column: 'فروش روزانه', note: 'انحراف شدید منفی (Z < -2.4)' }],
        column_mapping: {
          'تاريخ': 'date',
          'فروش كل (ريال)': 'revenue',
          'نرخ تبديل': 'conversion_rate',
        },
        issues: [
          { severity: 'WARNING', message: `${toFaDigits(persianDigitsCount)} رقم فارسی/عربی و کاراکتر ي/ك یکسان‌سازی شد.` },
          { severity: 'WARNING', message: 'واحد ریال به تومان تبدیل و جداکننده‌های هزارگان پاک‌سازی شد.' },
          { severity: 'INFO', message: '۲ ردیف تکراری حذف و ۳ سلول خالی با میانه متحرک جایگزین شد.' },
        ],
      },
      kpis_created: ['فروش روزانه', 'نرخ تبدیل وب‌سایت', 'میانگین سبد خرید'],
      anomalies_detected: 2,
    }
  },
}
