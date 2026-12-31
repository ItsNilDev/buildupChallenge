import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Edit3,
  MapPin,
  Maximize2,
  Plus,
  Truck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  formatPercentFa,
  formatShortToman,
  isoToJalali,
  toFaDigits,
} from '../../utils/format'
import { useModalBehavior } from '../../utils/useModalBehavior'

const STATUS_BADGE = {
  delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  in_transit: 'bg-sky-50 text-sky-700 border-sky-200',
  delayed: 'bg-amber-50 text-amber-800 border-amber-200',
  issue: 'bg-red-50 text-red-700 border-red-200',
  returned: 'bg-red-50 text-red-700 border-red-200',
}

// Spread neighboring pins (Alborz/Tehran) slightly at 1x zoom so badges never overlap
const PIN_OFFSETS = {
  تهران: { dx: 7, dy: 5 },
  البرز: { dx: -11, dy: -6 },
}

// Symmetric anchor="middle" offsets so RTL never flips labels back onto pin circles
const LABEL_OFFSETS = {
  تهران: { dx: 0, dy: 20, anchor: 'middle' },
  البرز: { dx: -4, dy: -15, anchor: 'middle' },
  گیلان: { dx: 0, dy: -15, anchor: 'middle' },
  مازندران: { dx: 0, dy: -15, anchor: 'middle' },
  'آذربایجان شرقی': { dx: 0, dy: -15, anchor: 'middle' },
  'خراسان رضوی': { dx: 0, dy: -15, anchor: 'middle' },
  اصفهان: { dx: 0, dy: 20, anchor: 'middle' },
  یزد: { dx: 0, dy: 20, anchor: 'middle' },
  خوزستان: { dx: 0, dy: 20, anchor: 'middle' },
  فارس: { dx: 0, dy: 20, anchor: 'middle' },
  کرمان: { dx: 0, dy: 20, anchor: 'middle' },
  هرمزگان: { dx: 0, dy: 20, anchor: 'middle' },
}

const MIN_ZOOM = 1
const MAX_ZOOM = 4

export default function ShipmentsMapView({
  shipments,
  onDeliverShipment,
  onUpdateShipment,
  onGoToCargoEntry,
}) {
  const [selectedProvince, setSelectedProvince] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [carrierFilter, setCarrierFilter] = useState('all')
  const [hoverInfo, setHoverInfo] = useState(null)
  const [editing, setEditing] = useState(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const [deliveringId, setDeliveringId] = useState(null)
  useModalBehavior(Boolean(editing), () => setEditing(null))

  // Map-only Zoom & Pan state (isolated from browser page zoom/scroll)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const mapHostRef = useRef(null)
  const svgRef = useRef(null)
  const dragRef = useRef({ active: false, moved: false, startClientX: 0, startClientY: 0, startPanX: 0, startPanY: 0 })
  const zoomStateRef = useRef({ zoom: 1, pan: { x: 0, y: 0 } })
  zoomStateRef.current = { zoom, pan }

  const summary = shipments?.summary || {}
  const provinces = shipments?.provinces || []
  const allProvinces = shipments?.all_provinces || []
  const carrierStats = shipments?.carrier_stats || []
  const items = shipments?.items || []
  const diagnoses = shipments?.bottleneck_diagnoses || []
  const mapGeo = shipments?.map_geo || null

  const activeByName = useMemo(
    () => new Map(provinces.map((p) => [p.province, p])),
    [provinces]
  )

  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      if (selectedProvince !== 'all' && it.province !== selectedProvince) return false
      if (statusFilter !== 'all' && it.status !== statusFilter) return false
      if (carrierFilter !== 'all' && it.carrier !== carrierFilter) return false
      return true
    })
  }, [items, selectedProvince, statusFilter, carrierFilter])

  const selectedProvData =
    selectedProvince !== 'all' ? activeByName.get(selectedProvince) : null

  const total = Number(summary.total || 0)
  const delivered = Number(summary.delivered || 0)
  const inTransit = Number(summary.in_transit || 0)
  const problematic = Number(summary.delayed || 0) + Number(summary.issue || 0)
  const returned = Number(summary.returned || 0)
  const onTime = Number(summary.on_time_rate_pct || 0)
  const avgDays = Number(summary.avg_delivery_days || 0)

  const hub = mapGeo?.hub || { city: 'تهران', x: 252.2, y: 171.5 }
  const hx = Number(hub.x || 252.2)
  const hy = Number(hub.y || 171.5)

  const baseBox = useMemo(() => {
    const parts = String(mapGeo?.viewBox || '0 0 640 580')
      .trim()
      .split(/\s+/)
      .map(Number)
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
      return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] }
    }
    return { x: 0, y: 0, w: 640, h: 580 }
  }, [mapGeo?.viewBox])

  const clampPan = useCallback(
    (nx, ny, targetZoom) => {
      if (targetZoom <= 1) return { x: 0, y: 0 }
      const maxX = (baseBox.w - baseBox.w / targetZoom) / 2
      const maxY = (baseBox.h - baseBox.h / targetZoom) / 2
      return {
        x: Math.max(-maxX, Math.min(maxX, nx)),
        y: Math.max(-maxY, Math.min(maxY, ny)),
      }
    },
    [baseBox.w, baseBox.h]
  )

  const applyZoom = useCallback(
    (nextZoomRaw, focusFracX = 0.5, focusFracY = 0.5) => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoomRaw.toFixed(2))))
      const { zoom: curZoom, pan: curPan } = zoomStateRef.current
      if (nextZoom === curZoom) return
      if (nextZoom <= 1) {
        setZoom(1)
        setPan({ x: 0, y: 0 })
        return
      }
      // Keep the point under cursor/focus stationary in SVG coordinates
      const curW = baseBox.w / curZoom
      const curH = baseBox.h / curZoom
      const curX = baseBox.x + (baseBox.w - curW) / 2 + curPan.x
      const curY = baseBox.y + (baseBox.h - curH) / 2 + curPan.y
      const svgFocusX = curX + focusFracX * curW
      const svgFocusY = curY + focusFracY * curH

      const newW = baseBox.w / nextZoom
      const newH = baseBox.h / nextZoom
      const newX = svgFocusX - focusFracX * newW
      const newY = svgFocusY - focusFracY * newH
      const rawPanX = newX - (baseBox.x + (baseBox.w - newW) / 2)
      const rawPanY = newY - (baseBox.y + (baseBox.h - newH) / 2)
      setZoom(nextZoom)
      setPan(clampPan(rawPanX, rawPanY, nextZoom))
    },
    [baseBox, clampPan]
  )

  // Non-passive wheel listener: ONLY zooms on Ctrl/Cmd+Wheel so normal vertical page scroll is NEVER hijacked!
  useEffect(() => {
    const el = mapHostRef.current
    if (!el) return
    const handleWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      e.stopPropagation()
      const rect = el.getBoundingClientRect()
      const fx = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5
      const fy = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5
      const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2
      applyZoom(zoomStateRef.current.zoom * factor, fx, fy)
    }
    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [applyZoom])

  function handlePointerDown(e) {
    if (zoomStateRef.current.zoom <= 1) return
    if (e.button !== 0) return
    dragRef.current = {
      active: true,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: zoomStateRef.current.pan.x,
      startPanY: zoomStateRef.current.pan.y,
    }
    setIsDragging(true)
  }

  function handlePointerMove(e) {
    if (!dragRef.current.active) return
    const dxPx = e.clientX - dragRef.current.startClientX
    const dyPx = e.clientY - dragRef.current.startClientY
    if (Math.hypot(dxPx, dyPx) > 4) {
      dragRef.current.moved = true
    }
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return
    const curZoom = zoomStateRef.current.zoom
    const curW = baseBox.w / curZoom
    const curH = baseBox.h / curZoom
    const nextPanX = dragRef.current.startPanX - (dxPx / rect.width) * curW
    const nextPanY = dragRef.current.startPanY - (dyPx / rect.height) * curH
    setPan(clampPan(nextPanX, nextPanY, curZoom))
  }

  function handlePointerUp() {
    if (!dragRef.current.active) return
    dragRef.current.active = false
    setIsDragging(false)
    setTimeout(() => {
      dragRef.current.moved = false
    }, 0)
  }

  const currentViewBox = useMemo(() => {
    const w = baseBox.w / zoom
    const h = baseBox.h / zoom
    const x = baseBox.x + (baseBox.w - w) / 2 + pan.x
    const y = baseBox.y + (baseBox.h - h) / 2 + pan.y
    return `${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`
  }, [baseBox, zoom, pan])

  const invPinScale = useMemo(() => 1 / Math.pow(zoom, 0.55), [zoom])

  const getPinCoords = useCallback(
    (p) => {
      const baseX = Number(p.map_x || hx)
      const baseY = Number(p.map_y || hy)
      const off = PIN_OFFSETS[p.province]
      if (!off) return { px: baseX, py: baseY }
      // Smoothly reduce artificial offset as the user zooms in closely
      const factor = 1 / Math.pow(zoom, 0.7)
      return {
        px: baseX + off.dx * factor,
        py: baseY + off.dy * factor,
      }
    },
    [hx, hy, zoom]
  )

  const geoProvinces = useMemo(() => {
    if (!mapGeo?.provinces) return []
    return [...mapGeo.provinces].sort(
      (a, b) => (a.name_fa === selectedProvince ? 1 : 0) - (b.name_fa === selectedProvince ? 1 : 0)
    )
  }, [mapGeo, selectedProvince])

  function toggleProvince(name) {
    if (dragRef.current.moved) return
    setSelectedProvince((prev) => (prev === name ? 'all' : name))
  }

  async function handleSaveEdit(e) {
    e.preventDefault()
    if (!editing || savingEdit) return
    setSavingEdit(true)
    try {
      const { shipment_id, ...rest } = editing
      await onUpdateShipment(shipment_id, {
        province: rest.province,
        city: rest.city,
        carrier: rest.carrier,
        customer_name: rest.customer_name,
        product_name: rest.product_name,
        weight_kg: Number(rest.weight_kg || 1),
        package_count: Number(rest.package_count || 1),
        packaging: rest.packaging,
        priority: rest.priority,
        value_toman: Number(rest.value_toman || 0),
        shipping_cost: Number(rest.shipping_cost || 0),
        eta_days: Number(rest.eta_days || 2),
        elapsed_days: Number(rest.elapsed_days || 0),
        status: rest.status,
        postal_code: rest.postal_code || '',
        receiver_phone: rest.receiver_phone || '',
        issue_note: rest.issue_note || '',
      })
      setEditing(null)
    } finally {
      setSavingEdit(false)
    }
  }

  const statCards = [
    { label: 'کل مرسولات', value: toFaDigits(total), sub: 'سراسر کشور', badge: 'زنده', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    { label: 'تحویل‌شده', value: toFaDigits(delivered), sub: 'تحویل موفق', badge: total > 0 ? formatPercentFa((delivered / total) * 100) : '۰٪', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { label: 'در مسیر', value: toFaDigits(inTransit), sub: 'بین‌شهری', badge: 'فعال', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
    { label: 'تأخیر و مشکل', value: toFaDigits(problematic), sub: `مرجوعی: ${toFaDigits(returned)}`, badge: problematic > 0 ? 'پیگیری' : 'صفر', cls: problematic > 0 ? 'bg-red-50 text-red-700 border-red-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { label: 'تحویل به‌موقع', value: formatPercentFa(onTime), sub: `میانگین ${toFaDigits(avgDays.toFixed(1))} روز`, badge: onTime >= 80 ? 'مطلوب' : 'زیر ۸۵٪', cls: onTime >= 80 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200' },
  ]

  return (
    <div className="space-y-6">
      {/* 5 Pure-Number Shipment Stat Cards (last card spans 2 cols on xs mobile so grid is balanced) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {statCards.map((c, idx) => (
          <div
            key={idx}
            className={`rounded-xl bg-white border border-slate-200/80 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2 ${
              idx === statCards.length - 1 ? 'col-span-2 sm:col-span-1' : ''
            }`}
          >
            <div className="text-[12px] text-slate-500">{c.label}</div>
            <div className="text-[22px] font-semibold text-slate-900 tabular-nums leading-none">
              {c.value}
            </div>
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
              <span className="text-[11.5px] text-slate-500">{c.sub}</span>
              <span className={`text-[11px] font-medium px-1.5 py-0.5 rounded border tabular-nums ${c.cls}`}>
                {c.badge}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Main Hero Moment: 31-Province Iran SVG Map + Bottleneck Diagnosis & Carriers */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <article className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15.5px] font-semibold text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-600" strokeWidth={1.7} />
                نقشه جغرافیایی مرسولات سراسر ایران (۳۱ استان)
              </h2>
              <p className="text-[12px] text-slate-500 mt-0.5">
                روی هر استان کلیک کنید تا مسیر، علت گلوگاه و لیست مرسولات آن فیلتر شود
              </p>
            </div>

            {selectedProvince !== 'all' && (
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-medium px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                  {selectedProvince}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedProvince('all')}
                  className="h-7 px-2.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-medium cursor-pointer"
                >
                  همه استان‌ها
                </button>
              </div>
            )}
          </div>

          {/* Quiet Legend */}
          <div className="flex flex-wrap items-center gap-4 text-[12px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
              تهران (هاب)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              عادی
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
              هشدار
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
              بحرانی
            </span>
          </div>

          {/* SVG Map Host — Isolated Zoom & Pan Container (allows normal vertical scroll on mobile when zoom === 1) */}
          <div
            ref={mapHostRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            style={{ touchAction: zoom > 1 ? 'none' : 'pan-y' }}
            className={`relative rounded-xl bg-slate-50/70 border border-slate-200/70 p-2 overflow-hidden select-none ${
              zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
            }`}
          >
            {mapGeo ? (
              <svg
                ref={svgRef}
                className="iran-map-svg"
                viewBox={currentViewBox}
                role="group"
                aria-label="نقشه تعاملی ۳۱ استان ایران"
              >
                {(mapGeo.water_labels || []).map((w, i) => (
                  <text
                    key={i}
                    className="map-water-label"
                    x={Number(w.x || 0).toFixed(1)}
                    y={Number(w.y || 0).toFixed(1)}
                    textAnchor="middle"
                  >
                    {w.label}
                  </text>
                ))}

                {/* 31 Provinces */}
                <g>
                  {geoProvinces.map((gp) => {
                    const stat = activeByName.get(gp.name_fa)
                    const statusCls = stat ? `prov-${stat.risk_level || 'ok'}` : 'prov-inactive'
                    const selCls = gp.name_fa === selectedProvince ? ' prov-selected' : ''
                    return (
                      <path
                        key={gp.name_fa}
                        className={`iran-province-path ${statusCls}${selCls}`}
                        d={gp.d}
                        tabIndex={stat ? 0 : -1}
                        role={stat ? 'button' : undefined}
                        aria-label={stat ? `استان ${gp.name_fa} (${toFaDigits(stat.total)} مرسوله)` : `استان ${gp.name_fa}`}
                        onClick={() => stat && toggleProvince(gp.name_fa)}
                        onKeyDown={(e) => {
                          if (stat && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault()
                            toggleProvince(gp.name_fa)
                          }
                        }}
                        onMouseEnter={() =>
                          setHoverInfo(
                            stat
                              ? { type: 'active', data: stat }
                              : { type: 'inactive', name: gp.name_fa }
                          )
                        }
                        onMouseLeave={() => setHoverInfo(null)}
                      />
                    )
                  })}
                </g>

                {/* Curved Routes from Tehran Hub */}
                <g pointerEvents="none">
                  {provinces
                    .filter((p) => p.province !== 'تهران')
                    .map((p) => {
                      const tehranPin = provinces.find((x) => x.province === 'تهران')
                      const startPt = tehranPin ? getPinCoords(tehranPin) : { px: hx, py: hy }
                      const endPt = getPinCoords(p)
                      const dist = Math.hypot(endPt.px - startPt.px, endPt.py - startPt.py) || 1
                      const midX = (startPt.px + endPt.px) / 2
                      const midY = (startPt.py + endPt.py) / 2 - Math.min(28, Math.max(8, dist * 0.14))
                      const stroke =
                        p.risk_level === 'critical'
                          ? '#dc2626'
                          : p.risk_level === 'warning'
                          ? '#d97706'
                          : '#2563eb'
                      const opacity =
                        selectedProvince === 'all' || selectedProvince === p.province ? 0.72 : 0.16
                      return (
                        <path
                          key={`route-${p.province}`}
                          d={`M ${startPt.px.toFixed(1)},${startPt.py.toFixed(1)} Q ${midX.toFixed(1)},${midY.toFixed(1)} ${endPt.px.toFixed(1)},${endPt.py.toFixed(1)}`}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={(p.risk_level === 'critical' ? 2 : 1.4) * invPinScale}
                          strokeDasharray={`${5 * invPinScale} ${4 * invPinScale}`}
                          opacity={opacity}
                        />
                      )
                    })}
                </g>

                {/* Province Pins (inverse-scaled on zoom + non-overlapping offsets) */}
                <g>
                  {provinces.map((p) => {
                    const { px, py } = getPinCoords(p)
                    const isHub = p.province === 'تهران'
                    const isSelected = selectedProvince === p.province
                    const color =
                      p.risk_level === 'critical'
                        ? '#dc2626'
                        : p.risk_level === 'warning'
                        ? '#d97706'
                        : isHub
                        ? '#2563eb'
                        : '#059669'
                    const r = isSelected ? 11 : 9
                    const offset = LABEL_OFFSETS[p.province] || { dx: 0, dy: -15, anchor: 'middle' }

                    return (
                      <g
                        key={`pin-${p.province}`}
                        className="map-pin-group"
                        transform={`translate(${px.toFixed(2)}, ${py.toFixed(2)}) scale(${invPinScale.toFixed(3)})`}
                        onClick={() => toggleProvince(p.province)}
                        onMouseEnter={() => setHoverInfo({ type: 'active', data: p })}
                        onMouseLeave={() => setHoverInfo(null)}
                      >
                        {isSelected && (
                          <circle
                            cx={0}
                            cy={0}
                            r={r + 4}
                            fill="none"
                            stroke="#1d4ed8"
                            strokeWidth="2"
                            strokeDasharray="3 2"
                          />
                        )}
                        <circle
                          cx={0}
                          cy={0}
                          r={r}
                          fill={color}
                          stroke="#ffffff"
                          strokeWidth="2"
                        />
                        <text
                          x={0}
                          y={3.4}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="9.5"
                          fontWeight="700"
                        >
                          {toFaDigits(p.total || 0)}
                        </text>
                        <text
                          x={offset.dx}
                          y={offset.dy}
                          textAnchor={offset.anchor}
                          fill="#0f172a"
                          fontSize="10.5"
                          fontWeight="600"
                          stroke="#ffffff"
                          strokeWidth="3.5"
                          paintOrder="stroke"
                        >
                          {p.city || p.province}
                        </text>
                      </g>
                    )
                  })}
                </g>
              </svg>
            ) : (
              <div className="py-20 text-center text-[13px] text-slate-400">
                در حال بارگذاری نقشه ۳۱ استان ایران...
              </div>
            )}

            {/* Map-Only Zoom & Pan Controls */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-3 end-3 z-10 flex items-center gap-1 rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200 shadow-sm p-1"
            >
              <button
                type="button"
                onClick={() => applyZoom(zoom * 1.35)}
                disabled={zoom >= MAX_ZOOM}
                title="بزرگ‌نمایی نقشه"
                className="w-7 h-7 rounded-lg hover:bg-slate-100 disabled:opacity-40 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <span className="px-1.5 text-[11px] font-bold text-slate-700 tabular-nums min-w-[40px] text-center">
                {toFaDigits(Math.round(zoom * 100))}٪
              </span>
              <button
                type="button"
                onClick={() => applyZoom(zoom / 1.35)}
                disabled={zoom <= MIN_ZOOM}
                title="کوچک‌نمایی نقشه"
                className="w-7 h-7 rounded-lg hover:bg-slate-100 disabled:opacity-40 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              {zoom > 1 && (
                <button
                  type="button"
                  onClick={() => applyZoom(1)}
                  title="بازنشانی نمای نقشه"
                  className="h-7 px-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  ریست
                </button>
              )}
            </div>

            {zoom === 1 && (
              <div className="hidden sm:block absolute bottom-3 start-3 pointer-events-none text-[11px] text-slate-500 bg-white/90 border border-slate-200/80 rounded-lg px-2 py-1">
                <bdi dir="ltr">Ctrl</bdi> + اسکرول یا دکمه‌های بزرگنمایی برای زوم
              </div>
            )}

            {/* Clean Hover Bar inside Map Corner */}
            {hoverInfo && (
              <div className="absolute top-3 start-3 rounded-lg bg-[#0f172a]/95 text-white px-3 py-2 text-[12px] shadow-lg pointer-events-none max-w-[260px]">
                {hoverInfo.type === 'active' ? (
                  <div className="space-y-0.5">
                    <div className="font-semibold text-blue-300">
                      {hoverInfo.data.province} ({hoverInfo.data.city})
                    </div>
                    <div className="tabular-nums text-[11.5px]">
                      کل: {toFaDigits(hoverInfo.data.total)} · مشکل: {toFaDigits(hoverInfo.data.delayed_or_issue)} · مرجوعی: {toFaDigits(hoverInfo.data.returned)}
                    </div>
                    <div className="tabular-nums text-[11.5px] text-slate-300">
                      میانگین زمان ارسال: {toFaDigits(Number(hoverInfo.data.avg_days || 0).toFixed(1))} روز
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="font-medium">استان {hoverInfo.name}</div>
                    <div className="text-[11px] text-slate-400">بدون مرسوله فعال</div>
                  </div>
                )}
              </div>
            )}
          </div>
        </article>

        {/* Diagnosis + Carriers Column */}
        <div className="lg:col-span-5 space-y-5">
          <article className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600" strokeWidth={1.7} />
                {selectedProvData ? `تحلیل ${selectedProvData.province}` : 'گلوگاه‌های ارسال'}
              </h3>
              <span className="text-[11.5px] font-medium px-2 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200">
                عیب‌یابی مسیر
              </span>
            </div>

            {selectedProvData ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between">
                  <strong className="font-semibold text-slate-900">
                    {selectedProvData.province} ({selectedProvData.city})
                  </strong>
                  <span className="text-[12px] text-slate-600 tabular-nums">
                    {toFaDigits(selectedProvData.total)} مرسوله · {toFaDigits(selectedProvData.avg_days)} روز
                  </span>
                </div>
                <p className="text-[12.5px] font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 m-0">
                  پیشنهاد: {toFaDigits(selectedProvData.recommended_action)}
                </p>
                <ul className="space-y-1 text-[12.5px] text-slate-600 list-disc ps-4 m-0">
                  {(selectedProvData.probable_causes || []).map((c, i) => (
                    <li key={i}>{toFaDigits(c)}</li>
                  ))}
                </ul>
              </div>
            ) : diagnoses.length > 0 ? (
              <div className="space-y-2.5">
                {diagnoses.map((d) => (
                  <div
                    key={d.id}
                    className={`rounded-xl bg-slate-50/80 border border-slate-200/80 border-s-[3px] ${
                      d.severity === 'critical' ? 'border-s-red-600' : 'border-s-amber-500'
                    } p-3.5 space-y-1.5`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-slate-900">
                        {toFaDigits(d.title)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedProvince(d.province)}
                        className="text-[11.5px] font-medium text-blue-600 hover:text-blue-700 shrink-0 cursor-pointer"
                      >
                        فیلتر نقشه
                      </button>
                    </div>
                    <p className="text-[12px] text-slate-600 m-0 leading-5">
                      {toFaDigits(d.probable_cause)}
                    </p>
                    <div className="text-[11.5px] text-slate-500 tabular-nums">
                      {toFaDigits(d.evidence)}
                    </div>
                    <div className="text-[12px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200/70 rounded-lg px-2.5 py-1.5">
                      اقدام: {toFaDigits(d.recommendation)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 text-[13px] text-slate-400">
                گلوگاه فعالی وجود ندارد
              </div>
            )}
          </article>

          {/* Carrier Performance */}
          <article className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3">
            <h3 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
              <Truck className="w-4 h-4 text-slate-500" strokeWidth={1.7} />
              عملکرد شرکت‌های حمل
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {carrierStats.map((c) => {
                const rate = Number(c.issue_rate_pct || 0)
                const cls =
                  rate >= 40
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : rate >= 20
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                return (
                  <div
                    key={c.carrier}
                    className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[13px] font-semibold text-slate-900 truncate">
                        {c.carrier}
                      </span>
                      <span className={`text-[11px] font-medium px-1.5 py-0.5 rounded border tabular-nums ${cls}`}>
                        خطا {formatPercentFa(rate)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11.5px] text-slate-500 tabular-nums">
                      <span>{toFaDigits(c.total)} مرسوله</span>
                      <span>{toFaDigits(Number(c.avg_days || 0).toFixed(1))} روز</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </article>
        </div>
      </div>

      {/* Shipments Data Table */}
      <article className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[15.5px] font-semibold text-slate-900">لیست مرسولات</h2>
            <span className="text-[12px] text-slate-500 tabular-nums">
              ({toFaDigits(filteredItems.length)} مورد)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedProvince}
              onChange={(e) => setSelectedProvince(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] text-slate-700"
            >
              <option value="all">همه استان‌ها</option>
              {provinces.map((p) => (
                <option key={p.province} value={p.province}>
                  {p.province}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] text-slate-700"
            >
              <option value="all">همه وضعیت‌ها</option>
              <option value="delayed">تأخیر خورده</option>
              <option value="issue">دارای مشکل</option>
              <option value="returned">مرجوعی</option>
              <option value="in_transit">در مسیر</option>
              <option value="delivered">تحویل شده</option>
            </select>

            <select
              value={carrierFilter}
              onChange={(e) => setCarrierFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] text-slate-700"
            >
              <option value="all">همه شرکت‌ها</option>
              {carrierStats.map((c) => (
                <option key={c.carrier} value={c.carrier}>
                  {c.carrier}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onGoToCargoEntry}
              className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              ثبت بار جدید
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[13px] text-start border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-[12px]">
                <th className="py-2.5 px-3 font-medium">کد پیگیری</th>
                <th className="py-2.5 px-3 font-medium">مقصد</th>
                <th className="py-2.5 px-3 font-medium">شرکت و مشخصات</th>
                <th className="py-2.5 px-3 font-medium">مشتری و کالا</th>
                <th className="py-2.5 px-3 font-medium">ارزش / کرایه</th>
                <th className="py-2.5 px-3 font-medium">وضعیت</th>
                <th className="py-2.5 px-3 font-medium text-end">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.map((s) => (
                <tr key={s.shipment_id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-3 align-top whitespace-nowrap">
                    <bdi dir="ltr" className="font-mono font-medium text-slate-900 block text-end">
                      {s.tracking_code || s.shipment_id}
                    </bdi>
                    <span className="text-[11.5px] text-slate-500 tabular-nums">{isoToJalali(s.date, true)}</span>
                  </td>
                  <td className="py-3 px-3 align-top">
                    <div className="font-medium text-slate-900">{s.province}</div>
                    <div className="text-[11.5px] text-slate-500">{s.city}</div>
                  </td>
                  <td className="py-3 px-3 align-top">
                    <div className="font-medium text-slate-800">{s.carrier}</div>
                    <div className="text-[11.5px] text-slate-500 tabular-nums mt-0.5">
                      {toFaDigits(s.weight_kg ?? 1.5)} کیلو · {toFaDigits(s.package_count ?? 1)} بسته · {s.packaging || 'استاندارد'}
                    </div>
                  </td>
                  <td className="py-3 px-3 align-top">
                    <div className="font-medium text-slate-900">{s.customer_name}</div>
                    <div className="text-[11.5px] text-slate-500">{s.product_name}</div>
                  </td>
                  <td className="py-3 px-3 align-top tabular-nums">
                    <div className="font-medium text-slate-900">{formatShortToman(s.value_toman)}</div>
                    <div className="text-[11.5px] text-slate-500">کرایه: {formatShortToman(s.shipping_cost)}</div>
                  </td>
                  <td className="py-3 px-3 align-top">
                    <span className={`inline-flex px-2 py-0.5 rounded-md border text-[11.5px] font-medium ${STATUS_BADGE[s.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                      {s.status_label || s.status}
                    </span>
                    <div className="text-[11.5px] text-slate-500 mt-1 tabular-nums max-w-[200px] truncate" title={s.issue_note}>
                      {toFaDigits(s.elapsed_days)} از {toFaDigits(s.eta_days)} روز
                      {s.issue_note ? ` · ${toFaDigits(s.issue_note)}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-3 align-top text-end">
                    <div className="inline-flex items-center gap-1.5">
                      {s.status !== 'delivered' && (
                        <button
                          type="button"
                          disabled={deliveringId === s.shipment_id}
                          onClick={async () => {
                            if (!window.confirm(`تحویل مرسوله ${s.tracking_code || s.shipment_id} به «${s.customer_name}» ثبت شود؟`)) return
                            setDeliveringId(s.shipment_id)
                            try {
                              await onDeliverShipment(s.shipment_id)
                            } finally {
                              setDeliveringId(null)
                            }
                          }}
                          className="h-7 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {deliveringId === s.shipment_id ? '...' : 'تحویل'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditing({ ...s })}
                        className="h-7 px-2.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        ویرایش
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    مرسوله‌ای در این فیلتر یافت نشد
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </article>

      {/* Full 17-Field Cargo Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ویرایش جزئیات مرسوله"
        >
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]" onClick={() => setEditing(null)} />
          <form
            onSubmit={handleSaveEdit}
            className="relative z-10 w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-[15px] text-slate-900">
                  ویرایش کامل جزئیات مرسوله (<bdi dir="ltr" className="font-mono">{editing.tracking_code}</bdi>)
                </h3>
                <p className="text-[12px] text-slate-500 mt-0.5">
                  تهران به {editing.province} ({editing.city})
                </p>
              </div>
              <button
                type="button"
                aria-label="بستن پنجره ویرایش"
                onClick={() => setEditing(null)}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-[13px]">
              <div className="grid sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">استان مقصد</span>
                  <select
                    value={editing.province}
                    onChange={(e) => {
                      const p = allProvinces.find((x) => x.province === e.target.value)
                      setEditing((prev) => ({
                        ...prev,
                        province: e.target.value,
                        city: p?.default_city || prev.city,
                      }))
                    }}
                    className="w-full h-9 rounded-lg border border-slate-200 px-2.5"
                  >
                    {(allProvinces.length > 0 ? allProvinces : provinces).map((p) => (
                      <option key={p.province} value={p.province}>{p.province}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">شهر مقصد</span>
                  <input
                    type="text"
                    value={editing.city || ''}
                    onChange={(e) => setEditing({ ...editing, city: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-3"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">شرکت حمل</span>
                  <input
                    type="text"
                    value={editing.carrier || ''}
                    onChange={(e) => setEditing({ ...editing, carrier: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-3"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">مشتری / گیرنده</span>
                  <input
                    type="text"
                    value={editing.customer_name || ''}
                    onChange={(e) => setEditing({ ...editing, customer_name: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-3"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">شرح بار / کالا</span>
                  <input
                    type="text"
                    value={editing.product_name || ''}
                    onChange={(e) => setEditing({ ...editing, product_name: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-3"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">وزن (کیلو)</span>
                  <input
                    type="number"
                    step="any"
                    min="0.1"
                    dir="ltr"
                    value={editing.weight_kg ?? 1.5}
                    onChange={(e) => setEditing({ ...editing, weight_kg: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">تعداد بسته</span>
                  <input
                    type="number"
                    min="1"
                    dir="ltr"
                    value={editing.package_count ?? 1}
                    onChange={(e) => setEditing({ ...editing, package_count: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">بسته‌بندی</span>
                  <select
                    value={editing.packaging || 'استاندارد'}
                    onChange={(e) => setEditing({ ...editing, packaging: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-2"
                  >
                    <option value="استاندارد">استاندارد</option>
                    <option value="ضدضربه">ضدضربه</option>
                    <option value="شکستنی">شکستنی</option>
                    <option value="یخچالی">یخچالی</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">اولویت</span>
                  <select
                    value={editing.priority || 'عادی'}
                    onChange={(e) => setEditing({ ...editing, priority: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-2"
                  >
                    <option value="عادی">عادی</option>
                    <option value="فوری">فوری</option>
                    <option value="ویژه">ویژه</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">ارزش (تومان)</span>
                  <input
                    type="number"
                    dir="ltr"
                    value={editing.value_toman ?? 0}
                    onChange={(e) => setEditing({ ...editing, value_toman: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">هزینه ارسال</span>
                  <input
                    type="number"
                    dir="ltr"
                    value={editing.shipping_cost ?? 0}
                    onChange={(e) => setEditing({ ...editing, shipping_cost: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">مهلت (روز)</span>
                  <input
                    type="number"
                    min="1"
                    dir="ltr"
                    value={editing.eta_days ?? 2}
                    onChange={(e) => setEditing({ ...editing, eta_days: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">سپری‌شده (روز)</span>
                  <input
                    type="number"
                    min="0"
                    dir="ltr"
                    value={editing.elapsed_days ?? 1}
                    onChange={(e) => setEditing({ ...editing, elapsed_days: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end tabular-nums"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">وضعیت</span>
                  <select
                    value={editing.status}
                    onChange={(e) => setEditing({ ...editing, status: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-2.5"
                  >
                    <option value="delivered">تحویل شده</option>
                    <option value="in_transit">در مسیر</option>
                    <option value="delayed">تأخیر خورده</option>
                    <option value="issue">دارای مشکل</option>
                    <option value="returned">مرجوعی</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">کدپستی ۱۰ رقمی</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={editing.postal_code || ''}
                    onChange={(e) => setEditing({ ...editing, postal_code: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[12px] text-slate-600 font-medium">تلفن گیرنده</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={editing.receiver_phone || ''}
                    onChange={(e) => setEditing({ ...editing, receiver_phone: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-200 px-2.5 text-end"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[12px] text-slate-600 font-medium">توضیح وضعیت یا عارضه</span>
                <input
                  type="text"
                  value={editing.issue_note || ''}
                  onChange={(e) => setEditing({ ...editing, issue_note: e.target.value })}
                  className="w-full h-9 rounded-lg border border-slate-200 px-3"
                />
              </label>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-9 px-4 rounded-lg bg-white border border-slate-200 text-slate-700 text-[13px] font-medium cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium cursor-pointer"
              >
                {savingEdit ? 'در حال ذخیره...' : 'ذخیره تغییرات بار'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
