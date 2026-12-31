import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Info, ShieldAlert, X } from 'lucide-react'
import { api, getApiSource, onApiSourceChange } from './api'
import LandingScreen from './components/layout/LandingScreen'
import Sidebar from './components/layout/Sidebar'
import TopBar from './components/layout/TopBar'
import {
  DataPrivacyFallbackView,
  ReportsFallbackView,
} from './components/layout/ModuleFallback'
import CommandCenter from './components/dashboard/CommandCenter'
import MetricsPage from './components/metrics/MetricsPage'
import ActionsPage from './components/actions/ActionsPage'
import MessageDraftModal from './components/actions/MessageDraftModal'
import SimulatorPage from './components/simulator/SimulatorPage'
import AnalystDrawer from './components/analyst/AnalystDrawer'
import { toFaDigits } from './utils/format'

// Auto-mount Part 3 components cleanly as soon as `feat/data-report-demo` merges (zero merge conflicts!)
const reportsGlob = import.meta.glob('./components/reports/ReportsTab.jsx', { eager: true })
const dataGlob = import.meta.glob('./components/data/DataPrivacyTab.jsx', { eager: true })
const ExternalReportsTab = Object.values(reportsGlob)[0]?.default || null
const ExternalDataPrivacyTab = Object.values(dataGlob)[0]?.default || null

export default function App() {
  const [entered, setEntered] = useState(false)
  const [activeTab, setActiveTab] = useState('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'dark'
    return window.localStorage.getItem('nabzmodir-theme') || 'dark'
  })

  const [workspaces, setWorkspaces] = useState([])
  const [activeWorkspaceId, setActiveWorkspaceId] = useState('kalamarket')
  const [overview, setOverview] = useState(null)
  const [metricsData, setMetricsData] = useState(null)
  const [actionsData, setActionsData] = useState([])
  const [selectedMetricKey, setSelectedMetricKey] = useState(null)

  const [refreshing, setRefreshing] = useState(false)
  const [regeneratingBrief, setRegeneratingBrief] = useState(false)
  const [simulatingCrisis, setSimulatingCrisis] = useState(false)
  const [apiSource, setApiSource] = useState(getApiSource())

  // Modals & Drawers
  const [messageModalAction, setMessageModalAction] = useState(null)
  const [analystOpen, setAnalystOpen] = useState(false)
  const [analystFocusedKpi, setAnalystFocusedKpi] = useState(null)
  const [analystMessages, setAnalystMessages] = useState([])

  // Toast notifications
  const [toast, setToast] = useState(null)

  const notify = useCallback((message, type = 'info') => {
    setToast({ id: Date.now(), message, type })
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3800)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      window.localStorage.setItem('nabzmodir-theme', theme)
    } catch {
      // ignore
    }
  }, [theme])

  useEffect(() => {
    return onApiSourceChange(setApiSource)
  }, [])

  const loadWorkspaceData = useCallback(async (wsId) => {
    setRefreshing(true)
    try {
      const [wsRes, ovRes, metRes, actRes, histRes] = await Promise.all([
        api.getWorkspaces(),
        api.getOverview(wsId),
        api.getMetrics(wsId),
        api.getActions(wsId),
        api.getAnalystHistory(wsId).catch(() => ({ messages: [] })),
      ])
      setWorkspaces(wsRes.workspaces || [])
      const resolvedId = wsId || ovRes?.workspace?.id || wsRes.active_workspace_id || 'kalamarket'
      setActiveWorkspaceId(resolvedId)
      setOverview(ovRes)
      setMetricsData(metRes)
      setActionsData(actRes.actions || ovRes.top_actions || [])
      setAnalystMessages(histRes.messages || [])
    } catch (err) {
      notify(err.message || 'خطا در دریافت اطلاعات', 'error')
    } finally {
      setRefreshing(false)
    }
  }, [notify])

  useEffect(() => {
    if (entered) {
      loadWorkspaceData(activeWorkspaceId)
    }
  }, [entered])

  async function handleEnterDemo(scenarioId = 'kalamarket') {
    try {
      await api.switchWorkspace(scenarioId).catch(() => {})
    } finally {
      setActiveWorkspaceId(scenarioId)
      setEntered(true)
      setActiveTab('dashboard')
      loadWorkspaceData(scenarioId)
    }
  }

  async function handleSwitchWorkspace(nextId) {
    setActiveWorkspaceId(nextId)
    setSelectedMetricKey(null)
    try {
      await api.switchWorkspace(nextId)
      await loadWorkspaceData(nextId)
      const wsName = workspaces.find((w) => w.id === nextId)?.name || nextId
      notify(`سناریوی فعال به «${wsName}» تغییر یافت.`, 'success')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleRegenerateBrief() {
    setRegeneratingBrief(true)
    try {
      const res = await api.generateBriefing(activeWorkspaceId)
      setOverview((prev) => (prev ? { ...prev, brief: res.brief } : prev))
      notify('خلاصه صبحگاهی با آخرین داده‌ها و پیام‌های تیم بازتولید شد.', 'success')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setRegeneratingBrief(false)
    }
  }

  async function handleSimulateAnomaly(payload = {}) {
    setSimulatingCrisis(true)
    try {
      const res = await api.simulateAnomaly({
        workspace_id: activeWorkspaceId,
        drop_percent: 30,
        ...payload,
      })
      await loadWorkspaceData(activeWorkspaceId)
      notify(
        `بحران تستی ثبت شد! امتیاز سلامت به ${toFaDigits(res.health?.score ?? '')} رسید و اقدام فوری ساخته شد.`,
        'warning'
      )
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSimulatingCrisis(false)
    }
  }

  async function handleResetScenario() {
    try {
      await api.resetScenario(activeWorkspaceId)
      await loadWorkspaceData(activeWorkspaceId)
      notify('داده‌های سناریو به وضعیت اولیه بازنشانی شد.', 'success')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleUpdateAction(actionId, patch) {
    const prevScore = overview?.health?.score
    try {
      const res = await api.updateAction(actionId, patch)
      await loadWorkspaceData(activeWorkspaceId)
      if (patch.status === 'DONE') {
        const nextScore = res.health?.score
        const delta = prevScore !== undefined && nextScore !== undefined ? nextScore - prevScore : 4
        notify(
          delta > 0
            ? `اقدام تکمیل شد! امتیاز سلامت کسب‌وکار +${toFaDigits(delta)} امتیاز بالا رفت.`
            : 'اقدام با موفقیت تکمیل شد.',
          'success'
        )
      } else if (patch.status === 'APPROVED') {
        notify('اقدام تأیید شد و در صف اجرا قرار گرفت.', 'success')
      }
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleCreateAction(payload) {
    try {
      await api.createAction({ workspace_id: activeWorkspaceId, ...payload })
      await loadWorkspaceData(activeWorkspaceId)
      notify('اقدام جدید با موفقیت به صف اقدامات اضافه شد.', 'success')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleReprioritize() {
    try {
      await api.reprioritizeActions(activeWorkspaceId)
      await loadWorkspaceData(activeWorkspaceId)
      notify('صف اقدامات بر اساس ناهنجاری‌های فعال مجدداً اولویت‌بندی شد.', 'success')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleCorrelateContext(payload) {
    try {
      const res = await api.correlateContext(payload)
      await loadWorkspaceData(activeWorkspaceId)
      notify(res.summary || 'پیام‌های تیم با اعداد فروش تطبیق داده شدند.', 'success')
      return res
    } catch (err) {
      notify(err.message, 'error')
      return null
    }
  }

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
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.answer,
          ...res,
        },
      ])
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  async function handleClearAnalyst() {
    await api.clearAnalystHistory(activeWorkspaceId)
    setAnalystMessages([])
  }

  function handleOpenAnalyst(kpi = null) {
    setAnalystFocusedKpi(kpi ? { ...kpi, _triggerId: Date.now() } : null)
    setAnalystOpen(true)
  }

  function handleInspectMetric(metricKey) {
    setSelectedMetricKey(metricKey)
    setActiveTab('metrics')
  }

  const activeWorkspace = useMemo(
    () =>
      workspaces.find((w) => w.id === activeWorkspaceId) ||
      overview?.workspace || {
        id: activeWorkspaceId,
        name: 'فروشگاه آنلاین کالامارکت',
        privacy_masking: true,
        data_quality_score: 96,
      },
    [workspaces, activeWorkspaceId, overview]
  )

  const urgentOpenCount = useMemo(
    () =>
      actionsData.filter(
        (a) =>
          a.status !== 'DONE' &&
          a.status !== 'DISMISSED' &&
          (a.priority_label === 'URGENT' || a.priority_label === 'HIGH')
      ).length,
    [actionsData]
  )

  if (!entered) {
    return (
      <LandingScreen
        onEnter={handleEnterDemo}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />
    )
  }

  const ReportsComponent = ExternalReportsTab || ReportsFallbackView
  const DataPrivacyComponent = ExternalDataPrivacyTab || DataPrivacyFallbackView

  return (
    <div className="min-h-screen executive-grid-bg flex text-slate-900 dark:text-slate-100">
      {/* Right Collapsible Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        urgentCount={urgentOpenCount}
        dataQualityScore={overview?.workspace?.data_quality_score ?? 96}
        aiStatus={overview?.ai_status}
        apiSource={apiSource}
        onGoLanding={() => setEntered(false)}
      />

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          workspaces={workspaces}
          activeWorkspaceId={activeWorkspaceId}
          onSwitchWorkspace={handleSwitchWorkspace}
          todayJalali={overview?.today_jalali || '۱۰ دی ۱۴۰۵'}
          aiStatus={overview?.ai_status}
          privacyMasking={Boolean(overview?.workspace?.privacy_masking ?? true)}
          onClickPrivacy={() => setActiveTab('data')}
          onOpenAnalyst={handleOpenAnalyst}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onRefresh={() => loadWorkspaceData(activeWorkspaceId)}
          refreshing={refreshing}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <CommandCenter
              overview={overview}
              onRegenerateBrief={handleRegenerateBrief}
              regeneratingBrief={regeneratingBrief}
              onAskWhyKpi={(kpi) => handleOpenAnalyst(kpi)}
              onInspectMetric={handleInspectMetric}
              onUpdateActionStatus={(id, status) => handleUpdateAction(id, { status })}
              onOpenMessageModal={setMessageModalAction}
              onGoToActions={() => setActiveTab('actions')}
              onCorrelateContext={handleCorrelateContext}
              onCreateAction={handleCreateAction}
              onSimulateCrisis={() => handleSimulateAnomaly()}
              onResetScenario={handleResetScenario}
              simulatingCrisis={simulatingCrisis}
              onNotify={notify}
            />
          )}

          {activeTab === 'metrics' && (
            <MetricsPage
              metricsData={metricsData}
              initialMetricKey={selectedMetricKey}
              onSimulateAnomaly={handleSimulateAnomaly}
              onResetScenario={handleResetScenario}
              onConvertToAction={handleCreateAction}
              onAskAnalyst={(metric) => handleOpenAnalyst(metric)}
              theme={theme}
            />
          )}

          {activeTab === 'actions' && (
            <ActionsPage
              actions={actionsData}
              teamMembers={activeWorkspace.team_members || []}
              health={overview?.health}
              onUpdateAction={handleUpdateAction}
              onCreateAction={handleCreateAction}
              onReprioritize={handleReprioritize}
              onOpenMessageModal={setMessageModalAction}
            />
          )}

          {activeTab === 'simulator' && (
            <SimulatorPage
              workspaceId={activeWorkspaceId}
              onRunSimulator={api.runSimulator}
              onCreateAction={handleCreateAction}
              theme={theme}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsComponent
              workspace={activeWorkspace}
              workspaceId={activeWorkspaceId}
              overview={overview}
              api={api}
              theme={theme}
              onRefresh={() => loadWorkspaceData(activeWorkspaceId)}
              onNotify={notify}
            />
          )}

          {activeTab === 'data' && (
            <DataPrivacyComponent
              workspace={activeWorkspace}
              workspaceId={activeWorkspaceId}
              workspaces={workspaces}
              overview={overview}
              api={api}
              theme={theme}
              onRefresh={() => loadWorkspaceData(activeWorkspaceId)}
              onSwitchWorkspace={handleSwitchWorkspace}
              onWorkspaceChange={handleSwitchWorkspace}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Global Message Draft Modal (3 Tones + Copy for Bale/Eitaa/Telegram/WhatsApp) */}
      <MessageDraftModal
        action={messageModalAction}
        onClose={() => setMessageModalAction(null)}
        onNotify={notify}
      />

      {/* Global Contextual Analyst Drawer (Click-to-Ask "چرا؟" + Persian Voice fa-IR) */}
      <AnalystDrawer
        open={analystOpen}
        workspaceId={activeWorkspaceId}
        focusedKpi={analystFocusedKpi}
        onClearFocus={() => setAnalystFocusedKpi(null)}
        messages={analystMessages}
        onSendMessage={handleSendAnalyst}
        onClearHistory={handleClearAnalyst}
        onAddProposedAction={handleCreateAction}
        onClose={() => setAnalystOpen(false)}
        onNotify={notify}
      />

      {/* Toast Banner */}
      {toast && (
        <div className="no-print fixed bottom-5 left-5 z-50 max-w-sm animate-in fade-in slide-in-from-bottom-3">
          <div
            className={`rounded-2xl px-4 py-3 shadow-2xl border flex items-center gap-2.5 text-xs font-bold backdrop-blur-xl ${
              toast.type === 'success'
                ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-200'
                : toast.type === 'warning'
                ? 'bg-amber-950/95 border-amber-500/40 text-amber-200'
                : toast.type === 'error'
                ? 'bg-rose-950/95 border-rose-500/40 text-rose-200'
                : 'bg-slate-900/95 border-slate-700 text-slate-100'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : toast.type === 'error' || toast.type === 'warning' ? (
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-cyan-400 shrink-0" />
            )}
            <span className="leading-5">{toast.message}</span>
            <button
              onClick={() => setToast(null)}
              className="mr-auto text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
