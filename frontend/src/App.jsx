import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Info, ShieldAlert, X } from 'lucide-react'
import { api } from './api'
import Sidebar from './components/layout/Sidebar'
import TopBar from './components/layout/TopBar'
import LandingScreen from './components/layout/LandingScreen'
import OverviewView from './components/ops/OverviewView'
import MessagesAlertsView from './components/ops/MessagesAlertsView'
import ShipmentsMapView from './components/ops/ShipmentsMapView'
import EntryStudioView from './components/ops/EntryStudioView'
import FinanceChecksView from './components/ops/FinanceChecksView'
import InventorySalesView from './components/ops/InventorySalesView'
import ActionsCenterView from './components/ops/ActionsCenterView'
import AnalyticsHubView from './components/ops/AnalyticsHubView'
import MessageDraftModal from './components/actions/MessageDraftModal'
import AnalystDrawer from './components/analyst/AnalystDrawer'
import DataPrivacyTab from './components/data/DataPrivacyTab'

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

export default function App() {
  const [showLanding, setShowLanding] = useState(
    () => typeof window !== 'undefined' && window.location.hash !== '#app'
  )
  const [activeTab, setActiveTab] = useState('overview')
  const [entrySubTab, setEntrySubTab] = useState('cargo')
  const [role, setRole] = useState('ceo')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Operational Prototype State (31-Province Shipments, Checks, Inventory, Alerts, Role Brief)
  const [opsData, setOpsData] = useState(null)
  const [focusedOpsActionId, setFocusedOpsActionId] = useState(null)

  // ModirYar AI / Analytics State (3 Scenarios, Z-Score, Simulator, Smart Analyst, Reports, Privacy)
  const [workspaces, setWorkspaces] = useState([])
  const [activeWorkspaceId, setActiveWorkspaceId] = useState('kalamarket')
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

  const notify = useCallback((message, type = 'info') => {
    setToast({ id: Date.now(), message, type })
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3800)
    return () => clearTimeout(t)
  }, [toast])

  // Keep clean Light theme (prototype default)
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
      setRefreshing(true)
      try {
        const [opsRes, wsRes, ovRes, metRes, actRes, histRes] = await Promise.all([
          api.getOpsDashboard(targetRole).catch(() => null),
          api.getWorkspaces().catch(() => ({ workspaces: [] })),
          api.getOverview(targetWsId).catch(() => null),
          api.getMetrics(targetWsId).catch(() => null),
          api.getActions(targetWsId).catch(() => ({ actions: [] })),
          api.getAnalystHistory(targetWsId).catch(() => ({ messages: [] })),
        ])
        if (opsRes) setOpsData(opsRes)
        if (wsRes?.workspaces) setWorkspaces(wsRes.workspaces)
        const resolvedId = targetWsId || ovRes?.workspace?.id || wsRes?.active_workspace_id || 'kalamarket'
        setActiveWorkspaceId(resolvedId)
        if (ovRes) setOverview(ovRes)
        if (metRes) setMetricsData(metRes)
        if (actRes?.actions) setAiActions(actRes.actions)
        if (histRes?.messages) setAnalystMessages(histRes.messages)
      } catch (err) {
        notify(err.message || 'خطا در دریافت داده‌ها', 'error')
      } finally {
        setRefreshing(false)
      }
    },
    [role, activeWorkspaceId, notify]
  )

  useEffect(() => {
    loadAll('ceo', 'kalamarket')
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
    try {
      const opsRes = await api.getOpsDashboard(nextRole)
      setOpsData(opsRes)
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleSwitchWorkspace(nextId) {
    setActiveWorkspaceId(nextId)
    setSelectedMetricKey(null)
    try {
      await api.switchWorkspace(nextId)
      await loadAll(role, nextId)
      const wsName = workspaces.find((w) => w.id === nextId)?.name || nextId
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
    }
  }

  async function handleUpdateShipment(shipmentId, payload) {
    try {
      const res = await api.updateShipment(shipmentId, payload)
      await applyOpsMutation(res, 'جزئیات بار به‌روزرسانی شد')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleSubmitShipment(payload) {
    try {
      const res = await api.addShipmentEntry(payload)
      await applyOpsMutation(res, 'مرسوله جدید ثبت شد و نقشه به‌روز گردید')
      setActiveTab('shipments')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleSubmitInvoice(payload) {
    try {
      const res = await api.addInvoiceEntry(payload)
      await applyOpsMutation(res, 'فاکتور ثبت شد')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleSubmitCheck(payload) {
    try {
      const res = await api.addCheckEntry(payload)
      await applyOpsMutation(res, 'تراکنش مالی ثبت شد')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleSubmitInventory(payload) {
    try {
      const res = await api.upsertInventoryEntry(payload)
      await applyOpsMutation(res, 'موجودی انبار به‌روزرسانی شد')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleSettleCheck(checkId) {
    try {
      const res = await api.settleCheck(checkId)
      await applyOpsMutation(res, 'چک تسویه شد و مانده بانک به‌روز گردید')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handlePayInvoice(invoiceId) {
    try {
      const res = await api.payInvoice(invoiceId)
      await applyOpsMutation(res, 'پرداخت فاکتور ثبت شد')
    } catch (err) {
      notify(err.message, 'error')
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

  // ModirYar AI Handlers (Smart Analyst, Kanban, Metrics, Correlator)
  async function handleSendAnalyst(payload) {
    const optimisticUser = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: payload.message,
      kpi_key: payload.kpi_key,
    }
    setAnalystMessages((prev) => [...prev, optimisticUser])
    try {
      const res = await api.analystChat(payload)
      setAnalystMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', content: res.answer, ...res },
      ])
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleAskQuickAnalyst(question) {
    try {
      const res = await api.analystChat({
        workspace_id: activeWorkspaceId,
        message: question,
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
    const res = await api.testAI({ ...payload, activate: true })
    if (res?.ok) {
      await loadAll(role, activeWorkspaceId)
      notify(`اتصال زنده AvalAI فعال شد (${res.model || payload.model})`, 'success')
    }
    return res
  }

  async function handleCreateAiAction(payload) {
    try {
      await api.createAction({ workspace_id: activeWorkspaceId, ...payload })
      await loadAll(role, activeWorkspaceId)
      notify('اقدام جدید به صف اقدامات اضافه شد', 'success')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleUpdateAiAction(id, patch) {
    try {
      await api.updateAction(id, patch)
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
      workspaces.find((w) => w.id === activeWorkspaceId) ||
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
      {/* Prototype Deep-Navy Fixed RTL Sidebar */}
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

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          pageTitle={VIEW_TITLES[activeTab] || 'داشبورد اصلی'}
          businessName={opsData?.business_name}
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

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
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
        </main>
      </div>

      {/* 3-Tone Message Draft Modal */}
      <MessageDraftModal
        action={messageModalAction}
        onClose={() => setMessageModalAction(null)}
        onNotify={notify}
      />

      {/* Unified Smart Analyst Drawer (gpt-6.1-terra + Voice fa-IR + Live Ops & KPIs) */}
      <AnalystDrawer
        open={analystOpen}
        workspaceId={activeWorkspaceId}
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

      {/* Quiet Executive Toast */}
      {toast && (
        <div className="no-print fixed bottom-5 start-5 z-50 max-w-sm">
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
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
