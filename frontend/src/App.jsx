import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, Info, Loader2, ShieldAlert, WifiOff, X } from 'lucide-react'
import { api, getApiSource, onApiSourceChange } from './api'
import Sidebar from './components/layout/Sidebar'
import TopBar from './components/layout/TopBar'
import LandingScreen from './components/layout/LandingScreen'
import OverviewView from './components/ops/OverviewView'

// Route-level & Drawer-level Code Splitting (slashes initial bundle well below 500kB!)
const MessagesAlertsView = lazy(() => import('./components/ops/MessagesAlertsView'))
const ShipmentsMapView = lazy(() => import('./components/ops/ShipmentsMapView'))
const EntryStudioView = lazy(() => import('./components/ops/EntryStudioView'))
const FinanceChecksView = lazy(() => import('./components/ops/FinanceChecksView'))
const InventorySalesView = lazy(() => import('./components/ops/InventorySalesView'))
const ActionsCenterView = lazy(() => import('./components/ops/ActionsCenterView'))
const AnalyticsHubView = lazy(() => import('./components/ops/AnalyticsHubView'))
const DataPrivacyTab = lazy(() => import('./components/data/DataPrivacyTab'))
const MessageDraftModal = lazy(() => import('./components/actions/MessageDraftModal'))
const AnalystDrawer = lazy(() => import('./components/analyst/AnalystDrawer'))

const VIEW_TITLES = {
  overview: 'داشبورد',
  messages: 'پیام‌ها و هشدارها',
  shipments: 'مرسولات سراسر ایران',
  entry: 'ثبت و ورود اطلاعات',
  finance: 'مالی و چک‌ها',
  inventory: 'انبار و فروش',
  actions: 'اقدامات و پیگیری‌ها',
  analytics: 'تحلیل و گزارش PDF',
  reports: 'تحلیل و گزارش PDF',
  privacy: 'تنظیمات، فایل و حریم خصوصی',
}

const OPS_TABS = new Set(['overview', 'messages', 'shipments', 'entry', 'finance', 'inventory', 'actions'])

function TabLoadingFallback() {
  return (
    <div className="rounded-2xl bg-white border border-slate-200/80 p-10 flex items-center justify-center gap-2 text-xs text-slate-500">
      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
      <span>در حال بارگذاری بخش...</span>
    </div>
  )
}

export default function App() {
  const [showLanding, setShowLanding] = useState(
    () => typeof window !== 'undefined' && window.location.hash !== '#app'
  )
  const [activeTab, setActiveTab] = useState('overview')
  const [entrySubTab, setEntrySubTab] = useState('cargo')
  const [role, setRole] = useState('ceo')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [apiSource, setApiSourceState] = useState(() => getApiSource())

  // Operational Prototype State (31-Province Shipments, Checks, Inventory, Alerts, Role Brief)
  const [opsData, setOpsData] = useState(null)
  const [focusedOpsActionId, setFocusedOpsActionId] = useState(null)

  // ModirYar AI / Analytics State (3 Scenarios, Z-Score, Simulator, Smart Analyst, Reports, Privacy)
  const [workspaces, setWorkspaces] = useState([])
  // Always synchronize to backend canonical ID (e.g. `ws_kalamarket`) instead of hardcoding slug!
  const [activeWorkspaceId, setActiveWorkspaceId] = useState('')
  const [overview, setOverview] = useState(null)
  const [metricsData, setMetricsData] = useState(null)
  const [aiActions, setAiActions] = useState([])
  const [selectedMetricKey, setSelectedMetricKey] = useState(null)

  // Analyst Drawer & Modals
  const [analystOpen, setAnalystOpen] = useState(false)
  const [analystFocusedKpi, setAnalystFocusedKpi] = useState(null)
  const [analystMessages, setAnalystMessages] = useState([])
  const [messageModalAction, setMessageModalAction] = useState(null)

  const [refreshing, setRefreshing] = useState(false)
  const [toast, setToast] = useState(null)

  // Sequence counters + AbortControllers to eliminate stale-response Race Conditions
  const loadSeqRef = useRef(0)
  const loadAbortRef = useRef(null)
  const roleSeqRef = useRef(0)
  const analystWsRef = useRef('')

  useEffect(() => {
    analystWsRef.current = activeWorkspaceId
  }, [activeWorkspaceId])

  useEffect(() => onApiSourceChange(setApiSourceState), [])

  const notify = useCallback((message, type = 'info') => {
    setToast({ id: Date.now(), message, type })
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'light')
  }, [])

  // Sync browser Back/Forward with #app hash
  useEffect(() => {
    const syncFromHash = () => {
      setShowLanding(window.location.hash !== '#app')
    }
    window.addEventListener('hashchange', syncFromHash)
    window.addEventListener('popstate', syncFromHash)
    return () => {
      window.removeEventListener('hashchange', syncFromHash)
      window.removeEventListener('popstate', syncFromHash)
    }
  }, [])

  const handleEnterApp = useCallback((targetTab = 'overview') => {
    if (targetTab) setActiveTab(targetTab)
    setShowLanding(false)
    if (window.location.hash !== '#app') {
      window.history.pushState(null, '', '#app')
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  const handleBackToLanding = useCallback(() => {
    setShowLanding(true)
    if (window.location.hash === '#app') {
      window.history.pushState(null, '', window.location.pathname + window.location.search)
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  const loadAll = useCallback(
    async (targetRole = role, targetWsId = activeWorkspaceId) => {
      const seq = ++loadSeqRef.current
      if (loadAbortRef.current) {
        loadAbortRef.current.abort()
      }
      const controller = new AbortController()
      loadAbortRef.current = controller
      const opts = { signal: controller.signal }

      setRefreshing(true)
      try {
        const wsParam = targetWsId || undefined
        const [opsRes, wsRes, ovRes, metRes, actRes, histRes] = await Promise.all([
          api.getOpsDashboard(targetRole, opts).catch(() => null),
          api.getWorkspaces(opts).catch(() => ({ workspaces: [] })),
          api.getOverview(wsParam, opts).catch(() => null),
          api.getMetrics(wsParam, opts).catch(() => null),
          api.getActions(wsParam, {}, opts).catch(() => ({ actions: [] })),
          api.getAnalystHistory(wsParam, opts).catch(() => ({ messages: [] })),
        ])
        // Ignore stale out-of-order response
        if (seq !== loadSeqRef.current) return

        if (opsRes) setOpsData(opsRes)
        if (wsRes?.workspaces) setWorkspaces(wsRes.workspaces)
        const canonicalId =
          ovRes?.workspace?.id ||
          wsRes?.active_workspace_id ||
          wsRes?.workspaces?.[0]?.id ||
          targetWsId ||
          ''
        if (canonicalId) setActiveWorkspaceId(canonicalId)
        if (ovRes) setOverview(ovRes)
        if (metRes) setMetricsData(metRes)
        if (actRes?.actions) setAiActions(actRes.actions)
        if (histRes?.messages) setAnalystMessages(histRes.messages)
      } catch (err) {
        if (err?.name !== 'AbortError' && seq === loadSeqRef.current) {
          notify(err.message || 'خطا در دریافت داده‌ها', 'error')
        }
      } finally {
        if (seq === loadSeqRef.current) {
          setRefreshing(false)
        }
      }
    },
    [role, activeWorkspaceId, notify]
  )

  useEffect(() => {
    loadAll('ceo', '')
    return () => {
      loadAbortRef.current?.abort()
    }
  }, [])

  async function applyOpsMutation(res, fallbackMsg) {
    const dash = res?.dashboard || (res?.health ? res : null)
    if (dash) {
      if (dash.role && dash.role !== role) {
        const refreshed = await api.getOpsDashboard(role).catch(() => dash)
        setOpsData(refreshed)
      } else {
        setOpsData(dash)
      }
    } else {
      const refreshed = await api.getOpsDashboard(role).catch(() => null)
      if (refreshed) setOpsData(refreshed)
    }
    const text = res?.message || res?.event_label || fallbackMsg
    if (text) notify(text, 'success')
  }

  async function handleChangeRole(nextRole) {
    setRole(nextRole)
    const rSeq = ++roleSeqRef.current
    try {
      const opsRes = await api.getOpsDashboard(nextRole)
      if (rSeq === roleSeqRef.current) {
        setOpsData(opsRes)
      }
    } catch (err) {
      if (rSeq === roleSeqRef.current) {
        notify(err.message, 'error')
      }
    }
  }

  async function handleSwitchWorkspace(nextId) {
    if (!nextId) return
    setActiveWorkspaceId(nextId)
    setSelectedMetricKey(null)
    try {
      const sw = await api.switchWorkspace(nextId)
      const canonical = sw?.workspace?.id || nextId
      setActiveWorkspaceId(canonical)
      await loadAll(role, canonical)
      const wsName = sw?.workspace?.name || workspaces.find((w) => w.id === canonical || w.slug === nextId)?.name || nextId
      notify(`سناریوی تحلیلی به «${wsName}» تغییر یافت`, 'success')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  // Operational Handlers
  async function handleDeliverShipment(shipmentId) {
    try {
      const res = await api.updateShipment(shipmentId, { status: 'delivered', issue_note: '' })
      await applyOpsMutation(res, 'تحویل مرسوله ثبت شد')
    } catch (err) {
      notify(err.message, 'error')
      throw err
    }
  }

  async function handleUpdateShipment(shipmentId, payload) {
    try {
      const res = await api.updateShipment(shipmentId, payload)
      await applyOpsMutation(res, 'جزئیات بار به‌روزرسانی شد')
    } catch (err) {
      notify(err.message, 'error')
      throw err
    }
  }

  async function handleSubmitShipment(payload) {
    try {
      const res = await api.addShipmentEntry(payload)
      await applyOpsMutation(res, 'مرسوله جدید ثبت شد و نقشه به‌روز گردید')
      setActiveTab('shipments')
    } catch (err) {
      notify(err.message, 'error')
      throw err
    }
  }

  async function handleSubmitInvoice(payload) {
    try {
      const res = await api.addInvoiceEntry(payload)
      await applyOpsMutation(res, 'فاکتور ثبت شد')
    } catch (err) {
      notify(err.message, 'error')
      throw err
    }
  }

  async function handleSubmitCheck(payload) {
    try {
      const res = await api.addCheckEntry(payload)
      await applyOpsMutation(res, 'تراکنش مالی ثبت شد')
    } catch (err) {
      notify(err.message, 'error')
      throw err
    }
  }

  async function handleSubmitInventory(payload) {
    try {
      const res = await api.upsertInventoryEntry(payload)
      await applyOpsMutation(res, 'موجودی انبار به‌روزرسانی شد')
    } catch (err) {
      notify(err.message, 'error')
      throw err
    }
  }

  async function handleSettleCheck(checkId) {
    try {
      const res = await api.settleCheck(checkId)
      await applyOpsMutation(res, 'چک تسویه شد و مانده بانک به‌روز گردید')
    } catch (err) {
      notify(err.message, 'error')
      throw err
    }
  }

  async function handlePayInvoice(invoiceId) {
    try {
      const res = await api.payInvoice(invoiceId)
      await applyOpsMutation(res, 'پرداخت فاکتور ثبت شد')
    } catch (err) {
      notify(err.message, 'error')
      throw err
    }
  }

  async function handleMarkMessageRead(msgId) {
    try {
      const res = await api.markMessageRead(msgId)
      await applyOpsMutation(res, null)
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleMarkAllRead() {
    try {
      const res = await api.markAllMessagesRead()
      await applyOpsMutation(res, 'همه پیام‌ها خوانده شدند')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleExecuteOpsAction(actionId, note) {
    try {
      const res = await api.executeOpsAction(actionId, note)
      await applyOpsMutation(res, 'اقدام با موفقیت ثبت اجرا شد')
    } catch (err) {
      notify(err.message, 'error')
      throw err
    }
  }

  async function handleSimulateOpsEvent(eventType) {
    try {
      const res = await api.simulateOpsEvent(eventType)
      await applyOpsMutation(res, 'رویداد بحران شبیه‌سازی شد و هشدار جدید ثبت گردید')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleUploadOpsCsv(file) {
    try {
      const res = await api.uploadOpsCsv(file)
      await applyOpsMutation(res, 'فایل CSV فاکتورها با موفقیت بارگذاری شد')
    } catch (err) {
      notify(err.message, 'error')
      throw err
    }
  }

  async function handleResetOpsDemo() {
    try {
      const res = await api.resetOpsDemo()
      await applyOpsMutation(res, 'داده‌های دمو به وضعیت اولیه بازنشانی شد')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  // Scope Analyst cleanly: Ops ("آوا") on operational tabs, Workspace KPIs on analytics/reports/KPI clicks
  const analystContextScope = useMemo(() => {
    if (analystFocusedKpi?.kpiKey || analystFocusedKpi?.key) return 'workspace'
    return OPS_TABS.has(activeTab) ? 'ops' : 'workspace'
  }, [activeTab, analystFocusedKpi])

  async function handleSendAnalyst(payload) {
    const sentWsId = payload.workspace_id || activeWorkspaceId
    const optimisticUser = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: payload.message,
      kpi_key: payload.kpi_key,
    }
    setAnalystMessages((prev) => [...prev, optimisticUser])
    try {
      const res = await api.analystChat({
        context_scope: analystContextScope,
        ...payload,
        workspace_id: sentWsId,
      })
      // Prevent stale response leaking into a different workspace if user switched mid-request!
      if (analystWsRef.current && sentWsId && analystWsRef.current !== sentWsId) {
        return
      }
      setAnalystMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', content: res.answer, ...res },
      ])
    } catch (err) {
      if (err?.name !== 'AbortError') {
        notify(err.message, 'error')
      }
    }
  }

  async function handleAskQuickAnalyst(question) {
    try {
      const res = await api.analystChat({
        workspace_id: activeWorkspaceId,
        message: question,
        context_scope: 'ops',
      })
      return res
    } catch {
      const fallback = await api.askOpsAssistant(question)
      return {
        answer: fallback.answer,
        key_numbers: (fallback.supporting_metrics || []).map((m) => ({
          label: m.label,
          value: m.value,
        })),
        evidence_badges: ['منبع: داده‌های عملیاتی زنده مدیریار'],
      }
    }
  }

  async function handleClearAnalyst() {
    await api.clearAnalystHistory(activeWorkspaceId)
    setAnalystMessages([])
  }

  async function handleActivateAi(payload) {
    const res = await api.activateAI({ ...payload, activate: true })
    if (res?.ok) {
      await loadAll(role, activeWorkspaceId)
      notify(`اتصال زنده AvalAI فعال شد (${res.model || payload.model})`, 'success')
    }
    return res
  }

  async function handleCreateAiAction(payload) {
    try {
      const created = await api.createAction({ workspace_id: activeWorkspaceId, ...payload })
      await loadAll(role, activeWorkspaceId)
      notify('اقدام جدید به صف اقدامات اضافه شد', 'success')
      return created
    } catch (err) {
      notify(err.message, 'error')
      throw err
    }
  }

  async function handleUpdateAiAction(id, patch) {
    try {
      await api.updateAction(id, patch, activeWorkspaceId)
      await loadAll(role, activeWorkspaceId)
      notify('وضعیت اقدام به‌روزرسانی شد', 'success')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleReprioritizeAiActions() {
    try {
      await api.reprioritizeActions(activeWorkspaceId)
      await loadAll(role, activeWorkspaceId)
      notify('اولویت‌بندی مجدد هوشمند انجام شد', 'success')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleSimulateAnomaly(payload = {}) {
    try {
      await api.simulateAnomaly({ workspace_id: activeWorkspaceId, drop_percent: 30, ...payload })
      await loadAll(role, activeWorkspaceId)
      notify('بحران تستی روی شاخص ثبت شد', 'warning')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleResetScenario() {
    try {
      await api.resetScenario(activeWorkspaceId)
      await loadAll(role, activeWorkspaceId)
      notify('سناریوی تحلیلی بازنشانی شد', 'success')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleCorrelateContext(payload) {
    try {
      const res = await api.correlateContext(payload)
      await loadAll(role, activeWorkspaceId)
      notify(res.summary || 'پیام‌های تیم با شاخص‌ها تطبیق داده شدند', 'success')
      return res
    } catch (err) {
      notify(err.message, 'error')
      return null
    }
  }

  function handleOpenAnalyst(context = null) {
    setAnalystFocusedKpi(context ? { ...context, _triggerId: Date.now() } : null)
    setAnalystOpen(true)
  }

  function goToEntry(sub = 'cargo') {
    setEntrySubTab(sub)
    setActiveTab('entry')
  }

  const unreadCount = Number(opsData?.unread_messages_count || 0)
  const shipSummary = opsData?.shipments?.summary || {}
  const shipmentIssueCount =
    Number(shipSummary.delayed || 0) + Number(shipSummary.issue || 0) + Number(shipSummary.returned || 0)
  const pendingActionsCount = (opsData?.actions || []).filter((a) => a.status !== 'done').length

  const activeWorkspace = useMemo(
    () =>
      workspaces.find((w) => w.id === activeWorkspaceId || w.slug === activeWorkspaceId) ||
      overview?.workspace || {
        id: activeWorkspaceId,
        name: opsData?.business_name || 'فروشگاه و پخش لوازم دیجیتال آوا',
        privacy_masking: true,
        data_quality_score: 96,
      },
    [workspaces, activeWorkspaceId, overview, opsData]
  )

  if (showLanding) {
    return (
      <LandingScreen
        onEnter={handleEnterApp}
        opsData={opsData}
        reportDateJalali={opsData?.report_date_jalali || overview?.today_jalali}
      />
    )
  }

  return (
    <div className="min-h-screen flex bg-[#f4f6f9] text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        businessName={opsData?.business_name}
        reportDateJalali={opsData?.report_date_jalali || overview?.today_jalali}
        unreadCount={unreadCount}
        shipmentIssueCount={shipmentIssueCount}
        pendingActionsCount={pendingActionsCount}
        aiStatus={overview?.ai_status}
        onOpenAnalyst={handleOpenAnalyst}
        onBackToLanding={handleBackToLanding}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          pageTitle={VIEW_TITLES[activeTab] || 'داشبورد اصلی'}
          businessName={
            OPS_TABS.has(activeTab)
              ? opsData?.business_name
              : activeWorkspace?.name || opsData?.business_name
          }
          reportDateJalali={opsData?.report_date_jalali || overview?.today_jalali}
          role={role}
          onChangeRole={handleChangeRole}
          unreadCount={unreadCount}
          onOpenMessages={() => setActiveTab('messages')}
          onQuickEntry={() => goToEntry('cargo')}
          onOpenAnalyst={handleOpenAnalyst}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRefresh={() => loadAll(role, activeWorkspaceId)}
          refreshing={refreshing}
        />

        {/* Transparent Offline Demo Banner whenever backend is unreachable */}
        {apiSource === 'demo-preview' && (
          <div className="no-print bg-amber-50 border-b border-amber-200 px-4 py-2 text-[12px] text-amber-900 flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>سرور بک‌اند در دسترس نیست؛ بخش‌های تحلیلی در حالت پیش‌نمایش آفلاین نمایش داده می‌شوند.</span>
            <button
              type="button"
              onClick={() => loadAll(role, activeWorkspaceId)}
              className="underline font-semibold text-amber-900 hover:text-amber-700 cursor-pointer"
            >
              تلاش مجدد
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <Suspense fallback={<TabLoadingFallback />}>
            {activeTab === 'overview' && (
              <OverviewView
                opsData={opsData}
                role={role}
                onNavigate={(dest) => (dest === 'entry' ? goToEntry('cargo') : setActiveTab(dest))}
                onOpenAnalyst={handleOpenAnalyst}
              />
            )}

            {activeTab === 'messages' && (
              <MessagesAlertsView
                messages={opsData?.messages || []}
                unreadCount={unreadCount}
                alerts={opsData?.alerts || []}
                workspaceId={activeWorkspaceId}
                onMarkRead={handleMarkMessageRead}
                onMarkAllRead={handleMarkAllRead}
                onJumpToAction={(actId) => {
                  setFocusedOpsActionId(actId)
                  setActiveTab('actions')
                }}
                onGoToShipments={() => setActiveTab('shipments')}
                onAskQuickAnalyst={handleAskQuickAnalyst}
                onOpenFullAnalyst={handleOpenAnalyst}
                onCorrelateContext={handleCorrelateContext}
                onCreateAction={handleCreateAiAction}
              />
            )}

            {activeTab === 'shipments' && (
              <ShipmentsMapView
                shipments={opsData?.shipments}
                onDeliverShipment={handleDeliverShipment}
                onUpdateShipment={handleUpdateShipment}
                onGoToCargoEntry={() => goToEntry('cargo')}
              />
            )}

            {activeTab === 'entry' && (
              <EntryStudioView
                opsData={opsData}
                initialTab={entrySubTab}
                onSubmitShipment={handleSubmitShipment}
                onSubmitInvoice={handleSubmitInvoice}
                onSubmitCheck={handleSubmitCheck}
                onSubmitInventory={handleSubmitInventory}
                onSimulateEvent={handleSimulateOpsEvent}
                onUploadCsv={handleUploadOpsCsv}
                onResetDemo={handleResetOpsDemo}
                onGoToPrivacyHygiene={() => setActiveTab('privacy')}
              />
            )}

            {activeTab === 'finance' && (
              <FinanceChecksView
                opsData={opsData}
                workspaceId={activeWorkspaceId}
                onSettleCheck={handleSettleCheck}
                onPayInvoice={handlePayInvoice}
                onGoToCheckEntry={() => goToEntry('check')}
                onRunSimulator={api.runSimulator}
                onCreateAction={handleCreateAiAction}
              />
            )}

            {activeTab === 'inventory' && (
              <InventorySalesView
                opsData={opsData}
                onAdjustInventory={handleSubmitInventory}
                onGoToInventoryEntry={() => goToEntry('inventory')}
              />
            )}

            {activeTab === 'actions' && (
              <ActionsCenterView
                opsActions={opsData?.actions || []}
                focusedOpsActionId={focusedOpsActionId}
                onClearFocusedOpsAction={() => setFocusedOpsActionId(null)}
                onExecuteOpsAction={handleExecuteOpsAction}
                aiActions={aiActions}
                teamMembers={activeWorkspace.team_members || []}
                health={overview?.health}
                onUpdateAiAction={handleUpdateAiAction}
                onCreateAiAction={handleCreateAiAction}
                onReprioritizeAiActions={handleReprioritizeAiActions}
                onOpenMessageModal={setMessageModalAction}
                onNotify={notify}
              />
            )}

            {(activeTab === 'analytics' || activeTab === 'reports') && (
              <AnalyticsHubView
                workspaces={workspaces}
                activeWorkspace={activeWorkspace}
                activeWorkspaceId={activeWorkspaceId}
                overview={overview}
                onSwitchWorkspace={handleSwitchWorkspace}
                metricsData={metricsData}
                selectedMetricKey={selectedMetricKey}
                onSimulateAnomaly={handleSimulateAnomaly}
                onResetScenario={handleResetScenario}
                onConvertToAction={handleCreateAiAction}
                onAskAnalyst={handleOpenAnalyst}
                onRunSimulator={api.runSimulator}
                onRefresh={() => loadAll(role, activeWorkspaceId)}
                onNotify={notify}
                initialTab={activeTab === 'reports' ? 'reports' : 'metrics'}
              />
            )}

            {activeTab === 'privacy' && (
              <DataPrivacyTab
                workspace={activeWorkspace}
                workspaceId={activeWorkspaceId}
                workspaces={workspaces}
                overview={overview}
                api={api}
                theme="light"
                onRefresh={() => loadAll(role, activeWorkspaceId)}
                onSwitchWorkspace={handleSwitchWorkspace}
                onWorkspaceChange={handleSwitchWorkspace}
                onNotify={notify}
              />
            )}
          </Suspense>
        </main>
      </div>

      <Suspense fallback={null}>
        {messageModalAction && (
          <MessageDraftModal
            action={messageModalAction}
            onClose={() => setMessageModalAction(null)}
            onNotify={notify}
          />
        )}

        {analystOpen && (
          <AnalystDrawer
            open={analystOpen}
            workspaceId={activeWorkspaceId}
            contextScope={analystContextScope}
            contextName={
              analystContextScope === 'ops'
                ? opsData?.business_name || 'فروشگاه و پخش لوازم دیجیتال آوا'
                : activeWorkspace?.name
            }
            overview={overview}
            aiStatus={overview?.ai_status}
            focusedKpi={analystFocusedKpi}
            onClearFocus={() => setAnalystFocusedKpi(null)}
            messages={analystMessages}
            onSendMessage={handleSendAnalyst}
            onClearHistory={handleClearAnalyst}
            onAddProposedAction={handleCreateAiAction}
            onActivateAi={handleActivateAi}
            onClose={() => setAnalystOpen(false)}
            onNotify={notify}
          />
        )}
      </Suspense>

      {/* Quiet Executive Toast */}
      {toast && (
        <div className="no-print fixed bottom-5 start-5 z-50 max-w-sm" role="status" aria-live="polite">
          <div
            className={`rounded-xl px-4 py-3 shadow-lg border flex items-center gap-2.5 text-[12.5px] font-medium ${
              toast.type === 'success'
                ? 'bg-[#0f172a] border-emerald-500/40 text-white'
                : toast.type === 'error'
                ? 'bg-red-700 border-red-600 text-white'
                : toast.type === 'warning'
                ? 'bg-amber-900 border-amber-700 text-amber-50'
                : 'bg-[#0f172a] border-slate-700 text-white'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : toast.type === 'error' || toast.type === 'warning' ? (
              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-blue-300 shrink-0" />
            )}
            <span className="leading-5 flex-1">{toast.message}</span>
            <button
              type="button"
              aria-label="بستن اعلان"
              onClick={() => setToast(null)}
              className="text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
