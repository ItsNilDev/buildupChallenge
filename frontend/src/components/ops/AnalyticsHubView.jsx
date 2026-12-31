import React, { useEffect, useState } from 'react'
import { Building2, FileBarChart2, LineChart, SlidersHorizontal } from 'lucide-react'
import MetricsPage from '../metrics/MetricsPage'
import SimulatorPage from '../simulator/SimulatorPage'
import ReportsTab from '../reports/ReportsTab'

export default function AnalyticsHubView({
  workspaces = [],
  activeWorkspace,
  activeWorkspaceId,
  overview,
  onSwitchWorkspace,
  metricsData,
  selectedMetricKey,
  onSimulateAnomaly,
  onResetScenario,
  onConvertToAction,
  onAskAnalyst,
  onRunSimulator,
  onRefresh,
  onNotify,
  initialTab = 'metrics',
}) {
  const [tab, setTab] = useState(initialTab) // 'metrics' | 'simulator' | 'reports'

  // Sync sub-tab whenever parent updates initialTab prop
  useEffect(() => {
    if (initialTab) {
      setTab(initialTab)
    }
  }, [initialTab])

  const selectedSelectVal =
    workspaces.find((w) => w.id === activeWorkspaceId || w.slug === activeWorkspaceId)?.id ||
    activeWorkspaceId ||
    ''

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap bg-slate-100 border border-slate-200/80 p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setTab('metrics')}
            className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'metrics'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LineChart className="w-3.5 h-3.5" strokeWidth={1.6} />
            روند ۳۰ روزه شاخص‌ها
          </button>
          <button
            type="button"
            onClick={() => setTab('simulator')}
            className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'simulator'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.6} />
            شبیه‌ساز بحران
          </button>
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`h-8 px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'reports'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileBarChart2 className="w-3.5 h-3.5" strokeWidth={1.6} />
            گزارش مدیریتی PDF
          </button>
        </div>

        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 h-9">
          <Building2 className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.6} />
          <span className="text-[12px] text-slate-500">سناریو:</span>
          <select
            aria-label="انتخاب سناریوی تحلیلی"
            value={selectedSelectVal}
            onChange={(e) => onSwitchWorkspace(e.target.value)}
            className="bg-transparent text-[12.5px] font-medium text-slate-900 focus:outline-none cursor-pointer"
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {tab === 'metrics' && (
        <MetricsPage
          metricsData={metricsData}
          initialMetricKey={selectedMetricKey}
          onSimulateAnomaly={onSimulateAnomaly}
          onResetScenario={onResetScenario}
          onConvertToAction={onConvertToAction}
          onAskAnalyst={onAskAnalyst}
          theme="light"
        />
      )}

      {tab === 'simulator' && (
        <SimulatorPage
          workspaceId={selectedSelectVal || activeWorkspaceId}
          baselineLabel={activeWorkspace?.name}
          onRunSimulator={onRunSimulator}
          onCreateAction={onConvertToAction}
          theme="light"
        />
      )}

      {tab === 'reports' && (
        <ReportsTab
          workspace={activeWorkspace}
          workspaceId={selectedSelectVal || activeWorkspaceId}
          overview={overview}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}
    </div>
  )
}
