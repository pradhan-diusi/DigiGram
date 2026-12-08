import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Filter,
  IndianRupee,
  Layers,
  MapPin,
  Plus,
  Receipt,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  DigiGramData,
  Project,
  ProjectDetailSubTab,
  ProjectStatus,
  WorkPlanItem,
  WorkPlanProgram,
} from '../types';
import {
  computeProjectSummary,
  type ProjectFinancialSummary,
} from '../utils/calculations';
import { formatCompactINR, formatINR } from '../utils/format';
import {
  DailySpendChart,
  DonutChart,
  SchemeComparisonChart,
  type DailySpendPoint,
  type DonutSegment,
  type SchemeBarDatum,
} from './DashboardCharts';
import { Badge, StatCard } from './ui/Primitives';

interface DashboardViewProps {
  data: DigiGramData;
  selectedProjectId: string | 'ALL';
  onOpenProject: (projectId: string, subTab?: ProjectDetailSubTab) => void;
  onNavigate: (tab: ActiveTab) => void;
  onQuickAddProject: () => void;
  canStartProject?: boolean;
  canOpenWorkPlan?: boolean;
}

type ProgramFilter = 'ALL' | WorkPlanProgram;

interface SchemeAnalyticsRow extends SchemeBarDatum {
  inProgressProjects: number;
  plannedProjects: number;
  onHoldProjects: number;
  activeOrPlanned: number;
  avgPhysicalProgress: number;
  remainingBalance: number;
  pendingDues: number;
}

const VARIANCE_BADGE: Record<
  ProjectFinancialSummary['varianceStatus'],
  { label: string; tone: 'emerald' | 'amber' | 'rose' }
> = {
  safe: { label: 'Under Budget', tone: 'emerald' },
  warning: { label: '75%+ Used', tone: 'amber' },
  critical: { label: 'Near Limit (90%+)', tone: 'rose' },
  overbudget: { label: 'Over Budget!', tone: 'rose' },
};

const STATUS_BADGE: Record<ProjectStatus, 'emerald' | 'sky' | 'amber' | 'rose'> = {
  Completed: 'emerald',
  'In Progress': 'sky',
  Planned: 'amber',
  'On Hold': 'rose',
};

function resolveProjectYear(project: Project, workPlanMap: Map<string, WorkPlanItem>): string {
  const linked = project.workPlanId ? workPlanMap.get(project.workPlanId) : undefined;
  return project.planningYear?.trim() || linked?.planningYear?.trim() || 'Unassigned';
}

function resolveProjectProgram(
  project: Project,
  workPlanMap: Map<string, WorkPlanItem>
): WorkPlanProgram | 'Direct' {
  const linked = project.workPlanId ? workPlanMap.get(project.workPlanId) : undefined;
  if (linked?.program) return linked.program;
  const schemeLower = (project.scheme || '').toLowerCase();
  if (schemeLower.includes('vb-gram') || schemeLower.includes('vb_gram')) return 'VB-GRAM-G';
  if (
    schemeLower.includes('finance') ||
    schemeLower.includes('xv') ||
    schemeLower.includes('xvi') ||
    schemeLower.includes('sfc')
  ) {
    return 'Finance Commission';
  }
  return 'Direct';
}

function buildFilteredDailySpend(projectIds: Set<string>, data: DigiGramData): DailySpendPoint[] {
  const map = new Map<string, DailySpendPoint>();
  const ensure = (date: string): DailySpendPoint => {
    let pt = map.get(date);
    if (!pt) {
      pt = { date, laborCost: 0, nonLaborCost: 0, totalDayCost: 0, workersPresent: 0 };
      map.set(date, pt);
    }
    return pt;
  };

  for (const att of data.attendance) {
    if (!projectIds.has(att.projectId)) continue;
    if (att.status === 'Absent' && att.computedWage === 0) continue;
    const pt = ensure(att.date);
    pt.laborCost += att.computedWage;
    pt.totalDayCost += att.computedWage;
    pt.workersPresent += att.multiplier > 0 ? 1 : 0;
  }

  for (const exp of data.expenses) {
    if (!projectIds.has(exp.projectId)) continue;
    const pt = ensure(exp.date);
    pt.nonLaborCost += exp.totalAmount;
    pt.totalDayCost += exp.totalAmount;
  }

  return Array.from(map.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 12);
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  selectedProjectId,
  onOpenProject,
  onNavigate,
  onQuickAddProject,
  canStartProject = true,
  canOpenWorkPlan = true,
}) => {
  const [planningYearFilter, setPlanningYearFilter] = useState<string>('ALL');
  const [programFilter, setProgramFilter] = useState<ProgramFilter>('ALL');
  const [schemeFilter, setSchemeFilter] = useState<string>('ALL');
  const [villageFilter, setVillageFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'ALL'>('ALL');
  const [schemeChartMode, setSchemeChartMode] = useState<'projects' | 'financials'>('projects');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filtersOpen) return;
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      if (filterWrapRef.current && !filterWrapRef.current.contains(ev.target as Node)) {
        setFiltersOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [filtersOpen]);

  const workPlans = data.workPlans ?? [];

  const workPlanMap = useMemo(() => {
    const map = new Map<string, WorkPlanItem>();
    for (const wp of workPlans) map.set(wp.id, wp);
    return map;
  }, [workPlans]);

  // Distinct dropdown options derived dynamically from live data
  const yearOptions = useMemo(() => {
    const set = new Set<string>();
    for (const wp of workPlans) {
      if (wp.planningYear?.trim()) set.add(wp.planningYear.trim());
    }
    for (const p of data.projects) {
      set.add(resolveProjectYear(p, workPlanMap));
    }
    return Array.from(set).sort((a, b) => {
      if (a === 'Unassigned') return 1;
      if (b === 'Unassigned') return -1;
      return b.localeCompare(a);
    });
  }, [workPlans, data.projects, workPlanMap]);

  const scopedForDropdowns = useMemo(() => {
    const wps = workPlans.filter((wp) => {
      if (planningYearFilter !== 'ALL' && wp.planningYear.trim() !== planningYearFilter) return false;
      if (programFilter !== 'ALL' && wp.program !== programFilter) return false;
      return true;
    });
    const projs = data.projects.filter((p) => {
      if (selectedProjectId !== 'ALL' && p.id !== selectedProjectId) return false;
      if (planningYearFilter !== 'ALL' && resolveProjectYear(p, workPlanMap) !== planningYearFilter) {
        return false;
      }
      if (programFilter !== 'ALL' && resolveProjectProgram(p, workPlanMap) !== programFilter) {
        return false;
      }
      return true;
    });
    return { wps, projs };
  }, [workPlans, data.projects, selectedProjectId, planningYearFilter, programFilter, workPlanMap]);

  const schemeOptions = useMemo(() => {
    const set = new Set<string>();
    for (const wp of scopedForDropdowns.wps) {
      if (wp.schemeName?.trim()) set.add(wp.schemeName.trim());
    }
    for (const p of scopedForDropdowns.projs) {
      if (p.scheme?.trim()) set.add(p.scheme.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [scopedForDropdowns]);

  const villageOptions = useMemo(() => {
    const set = new Set<string>();
    for (const wp of scopedForDropdowns.wps) {
      if (wp.village?.trim()) set.add(wp.village.trim());
    }
    for (const p of scopedForDropdowns.projs) {
      if (p.village?.trim()) set.add(p.village.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [scopedForDropdowns]);

  // Filtered Work Plan items and Projects
  const filteredWorkPlans = useMemo(() => {
    return workPlans.filter((wp) => {
      if (planningYearFilter !== 'ALL' && wp.planningYear.trim() !== planningYearFilter) return false;
      if (programFilter !== 'ALL' && wp.program !== programFilter) return false;
      if (schemeFilter !== 'ALL' && wp.schemeName.trim() !== schemeFilter) return false;
      if (villageFilter !== 'ALL' && wp.village.trim() !== villageFilter) return false;
      return true;
    });
  }, [workPlans, planningYearFilter, programFilter, schemeFilter, villageFilter]);

  const filteredProjects = useMemo(() => {
    return data.projects.filter((p) => {
      if (selectedProjectId !== 'ALL' && p.id !== selectedProjectId) return false;
      if (planningYearFilter !== 'ALL' && resolveProjectYear(p, workPlanMap) !== planningYearFilter) {
        return false;
      }
      if (programFilter !== 'ALL' && resolveProjectProgram(p, workPlanMap) !== programFilter) {
        return false;
      }
      if (schemeFilter !== 'ALL' && (p.scheme || '').trim() !== schemeFilter) return false;
      if (villageFilter !== 'ALL' && (p.village || '').trim() !== villageFilter) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      return true;
    });
  }, [
    data.projects,
    selectedProjectId,
    planningYearFilter,
    programFilter,
    schemeFilter,
    villageFilter,
    statusFilter,
    workPlanMap,
  ]);

  const summaries = useMemo(
    () => filteredProjects.map((p) => computeProjectSummary(p, data)),
    [filteredProjects, data]
  );

  // Global & Scheme-wise KPI Aggregation
  const analytics = useMemo(() => {
    const statusCounts: Record<ProjectStatus, number> = {
      Completed: 0,
      'In Progress': 0,
      Planned: 0,
      'On Hold': 0,
    };

    const schemeMap = new Map<string, SchemeAnalyticsRow>();
    const filteredWpIds = new Set(filteredWorkPlans.map((w) => w.id));

    const ensureScheme = (name: string): SchemeAnalyticsRow => {
      const key = name.trim() || 'Unspecified Scheme';
      let row = schemeMap.get(key);
      if (!row) {
        row = {
          scheme: key,
          workPlanCount: 0,
          totalProjects: 0,
          completedProjects: 0,
          inProgressProjects: 0,
          plannedProjects: 0,
          onHoldProjects: 0,
          activeOrPlanned: 0,
          completionRatio: 0,
          avgPhysicalProgress: 0,
          estimatedCost: 0,
          sanctionedBudget: 0,
          runningCost: 0,
          remainingBalance: 0,
          pendingDues: 0,
        };
        schemeMap.set(key, row);
      }
      return row;
    };

    // Only include Work Plan activities in scheme breakdown when Status filter is ALL
    // (Work Plan entries without a project don't have an execution Status).
    let totalWorkPlanEstimated = 0;
    let totalWorkPlanAllotted = 0;
    if (statusFilter === 'ALL' && selectedProjectId === 'ALL') {
      for (const wp of filteredWorkPlans) {
        const est = wp.estimatedCost || wp.allottedFund || 0;
        totalWorkPlanEstimated += est;
        totalWorkPlanAllotted += wp.allottedFund || 0;
        const row = ensureScheme(wp.schemeName);
        row.workPlanCount += 1;
        row.estimatedCost += est;
      }
    }

    let totalBudget = 0;
    let totalRunning = 0;
    let totalPaid = 0;
    let totalPending = 0;
    let totalLabor = 0;
    let totalMaterial = 0;
    let totalDhulai = 0;
    let totalTransport = 0;
    let totalOther = 0;
    let totalPhysicalProgress = 0;
    let unlinkedEstimated = 0;

    for (const s of summaries) {
      const p = s.project;
      statusCounts[p.status] += 1;
      totalPhysicalProgress += p.physicalProgress || 0;
      totalBudget += s.budget;
      totalRunning += s.totalRunningCost;
      totalPaid += s.totalPaidOut;
      totalPending += s.totalPendingDues;
      totalLabor += s.laborCost;
      totalMaterial += s.materialCost;
      totalDhulai += s.dhulaiCost;
      totalTransport += s.transportCost;
      totalOther += s.otherExpenseCost;

      const row = ensureScheme(p.scheme);
      row.totalProjects += 1;
      if (p.status === 'Completed') row.completedProjects += 1;
      else if (p.status === 'In Progress') row.inProgressProjects += 1;
      else if (p.status === 'Planned') row.plannedProjects += 1;
      else row.onHoldProjects += 1;

      row.avgPhysicalProgress += p.physicalProgress || 0;
      row.sanctionedBudget += s.budget;
      row.runningCost += s.totalRunningCost;
      row.pendingDues += s.totalPendingDues;

      // Avoid double-counting estimatedCost when already counted from filteredWorkPlans
      const alreadyCountedViaWp =
        statusFilter === 'ALL' &&
        selectedProjectId === 'ALL' &&
        p.workPlanId &&
        filteredWpIds.has(p.workPlanId);
      if (!alreadyCountedViaWp) {
        const fallbackEst = p.estimatedCost ?? s.budget;
        row.estimatedCost += fallbackEst;
        unlinkedEstimated += fallbackEst;
      }
    }

    const schemeRows = Array.from(schemeMap.values())
      .map((row) => {
        row.activeOrPlanned = row.inProgressProjects + row.plannedProjects + row.onHoldProjects;
        row.completionRatio =
          row.totalProjects > 0 ? (row.completedProjects / row.totalProjects) * 100 : 0;
        row.avgPhysicalProgress =
          row.totalProjects > 0 ? row.avgPhysicalProgress / row.totalProjects : 0;
        row.remainingBalance = row.sanctionedBudget - row.runningCost;
        return row;
      })
      .sort((a, b) => b.totalProjects - a.totalProjects || b.estimatedCost - a.estimatedCost);

    const totalProjects = summaries.length;
    const completedProjects = statusCounts.Completed;
    const completionRatio = totalProjects > 0 ? (completedProjects / totalProjects) * 100 : 0;
    const avgPhysicalProgress = totalProjects > 0 ? totalPhysicalProgress / totalProjects : 0;
    const totalEstimatedCost = totalWorkPlanEstimated + unlinkedEstimated;
    const variance = totalBudget - totalRunning;
    const budgetUsedPct = totalBudget > 0 ? (totalRunning / totalBudget) * 100 : 0;

    return {
      statusCounts,
      schemeRows,
      totalProjects,
      completedProjects,
      completionRatio,
      avgPhysicalProgress,
      totalEstimatedCost,
      totalWorkPlanAllotted,
      totalBudget,
      totalRunning,
      totalPaid,
      totalPending,
      variance,
      budgetUsedPct,
      costMix: { totalLabor, totalMaterial, totalDhulai, totalTransport, totalOther },
    };
  }, [summaries, filteredWorkPlans, statusFilter, selectedProjectId]);

  // Village-wise rollup for regional insights
  const villageRows = useMemo(() => {
    const map = new Map<
      string,
      { village: string; projects: number; completed: number; running: number; budget: number }
    >();
    for (const s of summaries) {
      const v = s.project.village?.trim() || s.project.ward || 'Unspecified';
      const entry = map.get(v) ?? { village: v, projects: 0, completed: 0, running: 0, budget: 0 };
      entry.projects += 1;
      if (s.project.status === 'Completed') entry.completed += 1;
      entry.running += s.totalRunningCost;
      entry.budget += s.budget;
      map.set(v, entry);
    }
    return Array.from(map.values())
      .sort((a, b) => b.projects - a.projects || b.running - a.running)
      .slice(0, 6);
  }, [summaries]);

  const filteredProjectIdSet = useMemo(
    () => new Set(filteredProjects.map((p) => p.id)),
    [filteredProjects]
  );

  const dayWisePoints = useMemo(
    () => buildFilteredDailySpend(filteredProjectIdSet, data),
    [filteredProjectIdSet, data]
  );

  const overOrCritical = summaries.filter(
    (s) => s.varianceStatus === 'overbudget' || s.varianceStatus === 'critical'
  );

  const activeFilterCount = [
    planningYearFilter !== 'ALL',
    programFilter !== 'ALL',
    schemeFilter !== 'ALL',
    villageFilter !== 'ALL',
    statusFilter !== 'ALL',
  ].filter(Boolean).length;
  const hasActiveFilters = activeFilterCount > 0;

  const resetFilters = () => {
    setPlanningYearFilter('ALL');
    setProgramFilter('ALL');
    setSchemeFilter('ALL');
    setVillageFilter('ALL');
    setStatusFilter('ALL');
    setFiltersOpen(false);
  };

  // Work Plan -> Started -> Completed conversion rate
  const wpStartedCount = useMemo(() => {
    if (filteredWorkPlans.length === 0) return 0;
    const wpIds = new Set(filteredWorkPlans.map((w) => w.id));
    return data.projects.filter((p) => p.workPlanId && wpIds.has(p.workPlanId)).length;
  }, [filteredWorkPlans, data.projects]);

  const wpStartedPct =
    filteredWorkPlans.length > 0 ? Math.min(100, (wpStartedCount / filteredWorkPlans.length) * 100) : 0;

  const statusSegments: DonutSegment[] = [
    {
      key: 'Completed',
      label: 'Completed',
      value: analytics.statusCounts.Completed,
      color: '#10b981',
      dotClass: 'bg-emerald-500',
    },
    {
      key: 'In Progress',
      label: 'In Progress',
      value: analytics.statusCounts['In Progress'],
      color: '#0ea5e9',
      dotClass: 'bg-sky-500',
    },
    {
      key: 'Planned',
      label: 'Planned',
      value: analytics.statusCounts.Planned,
      color: '#f59e0b',
      dotClass: 'bg-amber-500',
    },
    {
      key: 'On Hold',
      label: 'On Hold',
      value: analytics.statusCounts['On Hold'],
      color: '#f43f5e',
      dotClass: 'bg-rose-500',
    },
  ];

  const costSegments: DonutSegment[] = [
    {
      key: 'Material',
      label: 'Material',
      value: analytics.costMix.totalMaterial,
      color: '#f97316',
      dotClass: 'bg-orange-500',
    },
    {
      key: 'Labor',
      label: 'Labor (Mazdoori)',
      value: analytics.costMix.totalLabor,
      color: '#0ea5e9',
      dotClass: 'bg-sky-500',
    },
    {
      key: 'Dhulai',
      label: 'Khacchar Dhulai',
      value: analytics.costMix.totalDhulai,
      color: '#f59e0b',
      dotClass: 'bg-amber-500',
    },
    {
      key: 'Transport',
      label: 'Transportation',
      value: analytics.costMix.totalTransport,
      color: '#6366f1',
      dotClass: 'bg-indigo-500',
    },
    {
      key: 'Other',
      label: 'Machine / Misc',
      value: analytics.costMix.totalOther,
      color: '#10b981',
      dotClass: 'bg-emerald-500',
    },
  ];

  const paidPct =
    analytics.totalRunning > 0
      ? Math.min(100, (analytics.totalPaid / analytics.totalRunning) * 100)
      : 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Executive Header + Compact Collapsible Filter Trigger */}
      <div
        ref={filterWrapRef}
        className="relative bg-gradient-to-br from-orange-600 via-orange-600 to-amber-600 rounded-2xl p-4 sm:p-5 text-white shadow-sm"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-bold uppercase tracking-wider">
                <BarChart3 className="w-3.5 h-3.5" /> Executive Analytics
              </span>
              {planningYearFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setPlanningYearFilter('ALL')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-orange-700 text-[11px] font-bold"
                >
                  FY {planningYearFilter} <X className="w-3 h-3" />
                </button>
              )}
              {programFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setProgramFilter('ALL')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-orange-700 text-[11px] font-bold"
                >
                  {programFilter} <X className="w-3 h-3" />
                </button>
              )}
              {schemeFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSchemeFilter('ALL')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-orange-700 text-[11px] font-bold max-w-[180px] truncate"
                >
                  {schemeFilter} <X className="w-3 h-3 shrink-0" />
                </button>
              )}
              {villageFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setVillageFilter('ALL')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-orange-700 text-[11px] font-bold"
                >
                  {villageFilter} <X className="w-3 h-3" />
                </button>
              )}
              {statusFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('ALL')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-orange-700 text-[11px] font-bold"
                >
                  {statusFilter} <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <h2 className="text-base sm:text-xl font-extrabold mt-1">
              {selectedProjectId === 'ALL'
                ? 'Gram Sabha Performance & Analytics'
                : filteredProjects[0]?.name ?? 'Selected Project Analytics'}
            </h2>
            <p className="hidden sm:block text-orange-50/90 text-xs mt-0.5">
              Scheme-wise counts, Estimated Cost vs Spend, Completion Ratio &amp; Work Plan tracking
            </p>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              aria-label="Toggle dashboard filters"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                filtersOpen || hasActiveFilters
                  ? 'bg-white text-orange-700 border-white shadow-xs'
                  : 'bg-white/15 hover:bg-white/25 text-white border-white/25'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-orange-600 text-white text-[10px] font-extrabold">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {canOpenWorkPlan && (
              <button
                type="button"
                onClick={() => onNavigate('workplan')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 font-semibold text-xs transition-colors"
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Work Plan</span>
              </button>
            )}
            {canStartProject && (
              <button
                type="button"
                onClick={onQuickAddProject}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-orange-700 font-bold text-xs hover:bg-orange-50 transition-colors shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Start Project</span>
              </button>
            )}
          </div>
        </div>

        {/* Auto-Hide Filter Dropdown Panel */}
        {filtersOpen && (
          <div className="mt-3 bg-white text-slate-800 rounded-xl p-3.5 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <Filter className="w-3.5 h-3.5 text-orange-600" />
                Select Filter (Auto-closes on selection)
              </span>
              <div className="flex items-center gap-2">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-700 hover:text-orange-800 bg-orange-50 hover:bg-orange-100 px-2.5 py-1 rounded-lg transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  aria-label="Close filters"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Planning Year
                </label>
                <select
                  value={planningYearFilter}
                  onChange={(e) => {
                    setPlanningYearFilter(e.target.value);
                    setSchemeFilter('ALL');
                    setVillageFilter('ALL');
                    setFiltersOpen(false);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="ALL">All Planning Years ({yearOptions.length})</option>
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Work Plan Program
                </label>
                <select
                  value={programFilter}
                  onChange={(e) => {
                    setProgramFilter(e.target.value as ProgramFilter);
                    setSchemeFilter('ALL');
                    setFiltersOpen(false);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="ALL">All Programs</option>
                  <option value="Finance Commission">Finance Commission / SFC</option>
                  <option value="VB-GRAM-G">VB-GRAM-G</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Scheme Name
                </label>
                <select
                  value={schemeFilter}
                  onChange={(e) => {
                    setSchemeFilter(e.target.value);
                    setFiltersOpen(false);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="ALL">All Schemes ({schemeOptions.length})</option>
                  {schemeOptions.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Village / Tok
                </label>
                <select
                  value={villageFilter}
                  onChange={(e) => {
                    setVillageFilter(e.target.value);
                    setFiltersOpen(false);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="ALL">All Villages ({villageOptions.length})</option>
                  {villageOptions.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Project Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as ProjectStatus | 'ALL');
                    setFiltersOpen(false);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Completed">Completed</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Planned">Planned</option>
                  <option value="On Hold">On Hold</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Budget Overrun / Critical Alert Banner */}
      {overOrCritical.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-rose-900">
            <span className="font-bold">Budget Alert: </span>
            {overOrCritical.map((s) => `${s.project.name} (${s.budgetUsedPct.toFixed(0)}%)`).join(', ')}{' '}
            — Running cost is near or exceeding sanctioned budget.
          </div>
        </div>
      )}

      {/* Executive KPI Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard
          label="Total Projects"
          value={String(analytics.totalProjects)}
          sub={
            filteredWorkPlans.length > 0
              ? `${filteredWorkPlans.length} in Work Plan (${wpStartedPct.toFixed(0)}% started)`
              : `${analytics.statusCounts['In Progress']} in progress`
          }
          icon={<Layers className="w-5 h-5" />}
          tone="orange"
        />
        <StatCard
          label="Completed & Ratio"
          value={`${analytics.completionRatio.toFixed(1)}%`}
          sub={`${analytics.completedProjects}/${analytics.totalProjects} done • Avg ${analytics.avgPhysicalProgress.toFixed(0)}% work`}
          icon={<CheckCircle2 className="w-5 h-5" />}
          tone="emerald"
        />
        <StatCard
          label="Estimated Cost"
          value={formatCompactINR(analytics.totalEstimatedCost)}
          sub={`Full: ${formatINR(analytics.totalEstimatedCost)}`}
          icon={<ClipboardList className="w-5 h-5" />}
          tone="indigo"
        />
        <StatCard
          label="Sanctioned Budget"
          value={formatCompactINR(analytics.totalBudget)}
          sub={`Full: ${formatINR(analytics.totalBudget)}`}
          icon={<Wallet className="w-5 h-5" />}
          tone="sky"
        />
        <StatCard
          label="Running Cost"
          value={formatCompactINR(analytics.totalRunning)}
          sub={`${analytics.budgetUsedPct.toFixed(1)}% of sanctioned used`}
          icon={<IndianRupee className="w-5 h-5" />}
          tone={
            analytics.budgetUsedPct > 95
              ? 'rose'
              : analytics.budgetUsedPct > 75
                ? 'amber'
                : 'emerald'
          }
        />
        <StatCard
          label={analytics.variance >= 0 ? 'Remaining / Dues' : 'Budget Overrun'}
          value={formatCompactINR(Math.abs(analytics.variance))}
          sub={`Baaki Dues: ${formatINR(analytics.totalPending)}`}
          icon={
            analytics.variance >= 0 ? (
              <TrendingDown className="w-5 h-5" />
            ) : (
              <TrendingUp className="w-5 h-5" />
            )
          }
          tone={analytics.variance >= 0 ? 'emerald' : 'rose'}
        />
      </div>

      {/* Primary Visual Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Scheme Comparison Chart (Projects + Completion vs Financials) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Scheme-wise Analytics</h3>
              <p className="text-xs text-slate-500">
                Click any scheme bar to filter dashboard by that scheme
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setSchemeChartMode('projects')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                  schemeChartMode === 'projects'
                    ? 'bg-white text-orange-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Projects & Completion
              </button>
              <button
                type="button"
                onClick={() => setSchemeChartMode('financials')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                  schemeChartMode === 'financials'
                    ? 'bg-white text-orange-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cost Comparison (₹)
              </button>
            </div>
          </div>

          <SchemeComparisonChart
            rows={analytics.schemeRows}
            mode={schemeChartMode}
            selectedScheme={schemeFilter}
            onSelectScheme={setSchemeFilter}
          />
        </div>

        {/* Completion Ratio Donut & Work Plan Pipeline Funnel */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Completion Ratio & Status</h3>
                <p className="text-xs text-slate-500">
                  Click any status slice or row to filter projects
                </p>
              </div>
              {statusFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('ALL')}
                  className="text-xs font-bold text-orange-600 hover:text-orange-700"
                >
                  Show All
                </button>
              )}
            </div>

            <DonutChart
              segments={statusSegments}
              centerValue={`${analytics.completionRatio.toFixed(1)}%`}
              centerLabel="Completion Ratio"
              activeKey={statusFilter === 'ALL' ? null : statusFilter}
              onSelectSegment={(key) => {
                const st = key as ProjectStatus;
                setStatusFilter((prev) => (prev === st ? 'ALL' : st));
              }}
            />
          </div>

          {/* Work Plan -> Started -> Completed Funnel */}
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">Work Plan → Execution Pipeline</span>
              <span className="font-semibold text-slate-500">
                Avg Physical Progress: {analytics.avgPhysicalProgress.toFixed(0)}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-white border border-slate-200 p-2">
                <p className="text-[10px] font-bold uppercase text-slate-400">Work Plan</p>
                <p className="text-base font-extrabold text-slate-800">{filteredWorkPlans.length}</p>
              </div>
              <div className="rounded-lg bg-white border border-orange-200 p-2">
                <p className="text-[10px] font-bold uppercase text-orange-600">Started</p>
                <p className="text-base font-extrabold text-orange-700">{analytics.totalProjects}</p>
              </div>
              <div className="rounded-lg bg-white border border-emerald-200 p-2">
                <p className="text-[10px] font-bold uppercase text-emerald-600">Completed</p>
                <p className="text-base font-extrabold text-emerald-700">
                  {analytics.completedProjects}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Scheme-wise Detailed Analytics Summary Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Scheme-wise Project & Financial Summary
            </h3>
            <p className="text-xs text-slate-500">
              Complete breakdown of Work Plan count, Projects, Completion Ratio & Budgets
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {analytics.schemeRows.length} scheme(s)
          </span>
        </div>

        {analytics.schemeRows.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">
            No schemes match the current filter selection.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 bg-slate-50">
                  <th className="py-2.5 px-3 font-bold">Scheme Name</th>
                  <th className="py-2.5 px-3 font-bold text-right">Work Plan</th>
                  <th className="py-2.5 px-3 font-bold text-right">Projects</th>
                  <th className="py-2.5 px-3 font-bold text-right">Completed</th>
                  <th className="py-2.5 px-3 font-bold text-right">Active / Planned</th>
                  <th className="py-2.5 px-3 font-bold min-w-[140px]">Completion Ratio</th>
                  <th className="py-2.5 px-3 font-bold text-right">Estimated Cost</th>
                  <th className="py-2.5 px-3 font-bold text-right">Sanctioned</th>
                  <th className="py-2.5 px-3 font-bold text-right">Running Cost</th>
                  <th className="py-2.5 px-3 font-bold text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.schemeRows.map((row) => {
                  const isActive = schemeFilter === row.scheme;
                  return (
                    <tr
                      key={row.scheme}
                      onClick={() => setSchemeFilter(isActive ? 'ALL' : row.scheme)}
                      className={`cursor-pointer transition-colors ${
                        isActive ? 'bg-orange-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-bold text-slate-900">{row.scheme}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-slate-600">
                        {row.workPlanCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                        {row.totalProjects}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                        {row.completedProjects}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-600">
                        {row.activeOrPlanned}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${Math.min(100, row.completionRatio)}%` }}
                            />
                          </div>
                          <span className="w-11 text-right font-bold text-slate-800">
                            {row.completionRatio.toFixed(0)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-indigo-700">
                        {formatINR(row.estimatedCost)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-sky-700">
                        {formatINR(row.sanctionedBudget)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-orange-700">
                        {formatINR(row.runningCost)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold ${
                          row.remainingBalance >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {formatINR(row.remainingBalance)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-extrabold text-slate-900">
                  <td className="py-2.5 px-3">Total / Overall</td>
                  <td className="py-2.5 px-3 text-right">
                    {statusFilter === 'ALL' && selectedProjectId === 'ALL'
                      ? filteredWorkPlans.length
                      : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right">{analytics.totalProjects}</td>
                  <td className="py-2.5 px-3 text-right text-emerald-700">
                    {analytics.completedProjects}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {analytics.totalProjects - analytics.completedProjects}
                  </td>
                  <td className="py-2.5 px-3 text-emerald-700">
                    {analytics.completionRatio.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-3 text-right text-indigo-700">
                    {formatINR(analytics.totalEstimatedCost)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-sky-700">
                    {formatINR(analytics.totalBudget)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-orange-700">
                    {formatINR(analytics.totalRunning)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right ${
                      analytics.variance >= 0 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {formatINR(analytics.variance)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Secondary Analytics Row: Cost Composition + Cashflow + Daily Trend + Village Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Cost Mix Donut + Cashflow Split */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">Expenditure Composition</h3>
              <p className="text-xs text-slate-500">Material, Labor, Dhulai & Transport share</p>
            </div>
            <Receipt className="w-4 h-4 text-slate-400" />
          </div>

          <DonutChart
            segments={costSegments}
            centerValue={formatCompactINR(analytics.totalRunning)}
            centerLabel="Total Spend"
            size={164}
            strokeWidth={20}
            formatValue={(v) => formatCompactINR(v)}
          />

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-emerald-700">Paid: {formatINR(analytics.totalPaid)}</span>
              <span className="text-amber-700">Pending Baaki: {formatINR(analytics.totalPending)}</span>
            </div>
            <div className="h-2.5 bg-amber-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all"
                style={{ width: `${paidPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Daily Spend Trend Chart */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Daily Spend Trend</h3>
              <p className="text-xs text-slate-500">Last {dayWisePoints.length || 0} active days</p>
            </div>
            <Calendar className="w-4 h-4 text-slate-400" />
          </div>
          <DailySpendChart points={dayWisePoints} />
        </div>

        {/* Village / Tok Performance */}
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Village Breakdown</h3>
              <p className="text-xs text-slate-500">Click village to filter</p>
            </div>
            <MapPin className="w-4 h-4 text-slate-400" />
          </div>

          {villageRows.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No village data yet.</p>
          ) : (
            <div className="space-y-2.5">
              {villageRows.map((vr) => {
                const ratio = vr.projects > 0 ? (vr.completed / vr.projects) * 100 : 0;
                const isSelected = villageFilter === vr.village;
                return (
                  <button
                    key={vr.village}
                    type="button"
                    onClick={() => setVillageFilter(isSelected ? 'ALL' : vr.village)}
                    className={`w-full text-left rounded-xl p-2.5 border transition-colors ${
                      isSelected
                        ? 'border-orange-400 bg-orange-50/50'
                        : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-800 truncate">{vr.village}</span>
                      <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                        {vr.completed}/{vr.projects} ({ratio.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-orange-500 rounded-full"
                        style={{ width: `${Math.max(4, ratio)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Spend: {formatCompactINR(vr.running)} / {formatCompactINR(vr.budget)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Filtered Projects Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Filtered Projects ({summaries.length})
            </h3>
            <p className="text-xs text-slate-500">
              Tap any project to open Attendance, Expenses, Work Logs & Payments
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="text-xs font-semibold text-orange-600 hover:text-orange-700 inline-flex items-center gap-1"
          >
            Manage All <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {summaries.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No projects match the selected filters.{' '}
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="font-bold text-orange-600 underline ml-1"
              >
                Reset filters
              </button>
            ) : (
              'Click "Start New Project" to add one.'
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {summaries.map((s) => {
              const badge = VARIANCE_BADGE[s.varianceStatus];
              const barWidth = Math.min(100, Math.max(2, s.budgetUsedPct));
              const barColor =
                s.varianceStatus === 'overbudget' || s.varianceStatus === 'critical'
                  ? 'bg-rose-500'
                  : s.varianceStatus === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-orange-500';
              const isSelected = selectedProjectId === s.project.id;
              const yearLabel = resolveProjectYear(s.project, workPlanMap);

              return (
                <div
                  key={s.project.id}
                  onClick={() => onOpenProject(s.project.id, 'overview')}
                  className={`cursor-pointer rounded-xl border p-3.5 transition-all ${
                    isSelected
                      ? 'border-orange-500 bg-orange-50/40 ring-1 ring-orange-500/30'
                      : 'border-slate-200 hover:border-orange-400 hover:bg-slate-50/60'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-bold text-slate-500 uppercase">
                          {s.project.code}
                        </span>
                        {yearLabel !== 'Unassigned' && (
                          <Badge tone="slate">{yearLabel}</Badge>
                        )}
                        <Badge tone={STATUS_BADGE[s.project.status]}>{s.project.status}</Badge>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </div>
                      <h4 className="font-bold text-slate-900 text-sm mt-1 line-clamp-1">
                        {s.project.name}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                        {s.project.village ? `${s.project.village} • ` : ''}
                        {s.project.ward} • {s.project.scheme}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-slate-500">Running / Budget</p>
                      <p className="text-sm font-bold text-slate-900">
                        {formatINR(s.totalRunningCost)}{' '}
                        <span className="text-slate-400 font-normal">/ {formatINR(s.budget)}</span>
                      </p>
                      <p
                        className={`text-xs font-semibold mt-0.5 ${
                          s.varianceAmount >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {s.varianceAmount >= 0
                          ? `Remaining: ${formatINR(s.varianceAmount)}`
                          : `Overrun: ${formatINR(Math.abs(s.varianceAmount))}`}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[11px] font-medium text-slate-600 mb-1">
                        <span>Budget Used</span>
                        <span>{s.budgetUsedPct.toFixed(1)}%</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${barWidth}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] font-medium text-slate-600 mb-1">
                        <span>Physical Progress</span>
                        <span>{s.project.physicalProgress}%</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${s.project.physicalProgress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {s.totalPendingDues > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-amber-800">
                      <span>
                        Pending: Labor {formatINR(s.laborPending)} + Bills {formatINR(s.expensePending)}
                      </span>
                      <span className="font-bold">Total Baaki: {formatINR(s.totalPendingDues)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
