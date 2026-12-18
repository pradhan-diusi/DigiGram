import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ClipboardCheck,
  Edit3,
  FileText,
  IndianRupee,
  LayoutGrid,
  MapPin,
  Receipt,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  AttendanceStatus,
  DailyLog,
  DigiGramData,
  Expense,
  NmmsAttendanceStatus,
  Project,
  ProjectAssignment,
  ProjectDetailSubTab,
  VbGramWageRates,
  Worker,
  WorkerPayment,
  WorkerRole,
} from '../types';
import { computeProjectSummary } from '../utils/calculations';
import { formatDateIN, formatINR, getTodayISO } from '../utils/format';
import { sanitizeIntegerInput } from '../utils/validation';
import { ExpensesView } from './ExpensesView';
import { PaymentsView } from './PaymentsView';
import { ProjectAttendanceTab } from './ProjectAttendanceTab';
import { ProjectTeamTab } from './ProjectTeamTab';
import { Badge, StatCard } from './ui/Primitives';

interface ProjectDetailViewProps {
  project: Project;
  data: DigiGramData;
  activeSubTab: ProjectDetailSubTab;
  onChangeSubTab: (tab: ProjectDetailSubTab) => void;
  onBack: () => void;
  onEditProject: (project: Project) => void;
  onUpdateProject: (id: string, patch: Partial<Project>) => void;
  onAssignWorker: (params: {
    projectId: string;
    workerId: string;
    role: WorkerRole;
    dailyWage: number;
  }) => void;
  onUpdateAssignment: (
    projectId: string,
    workerId: string,
    patch: Partial<Pick<ProjectAssignment, 'role' | 'dailyWage'>>
  ) => void;
  onUnassignWorker: (projectId: string, workerId: string) => void;
  onAddWorker: (w: Omit<Worker, 'id'>) => Worker;
  onMarkAttendance: (params: {
    projectId: string;
    workerId: string;
    date: string;
    status: AttendanceStatus;
    dailyWageApplied: number;
    overtimeBonus?: number;
    taskNote?: string;
    nmmsStatus?: NmmsAttendanceStatus;
    nmmsMarkedDate?: string;
  }) => void;
  onUpdateVbGramWageRates?: (
    rates: VbGramWageRates,
    options?: { syncExistingAttendance?: boolean }
  ) => void;
  onRemoveAttendance: (id: string) => void;
  onAddWorkerPayment: (p: Omit<WorkerPayment, 'id'>) => void;
  onAddExpense: (exp: Omit<Expense, 'id'>) => void;
  onUpdateExpense: (id: string, patch: Partial<Expense>) => void;
  onDeleteExpense: (id: string) => void;
  onAddDailyLog: (log: Omit<DailyLog, 'id'>) => void;
  onDeleteDailyLog: (id: string) => void;
  openExpenseSignal: number;
}

export const ProjectDetailView: React.FC<ProjectDetailViewProps> = ({
  project,
  data,
  activeSubTab,
  onChangeSubTab,
  onBack,
  onEditProject,
  onUpdateProject,
  onAssignWorker,
  onUpdateAssignment,
  onUnassignWorker,
  onAddWorker,
  onMarkAttendance,
  onRemoveAttendance,
  onUpdateVbGramWageRates,
  onAddWorkerPayment,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  onAddDailyLog,
  onDeleteDailyLog,
  openExpenseSignal,
}) => {
  const summary = computeProjectSummary(project, data);
  const assignedCount = data.assignments.filter((a) => a.projectId === project.id).length;
  const projectExpensesCount = data.expenses.filter((e) => e.projectId === project.id).length;

  const [logForm, setLogForm] = useState({
    date: getTodayISO(),
    workSummary: '',
    measurementNote: '',
    issuesOrRemarks: '',
  });

  const handleSaveLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!logForm.workSummary.trim()) return;
    onAddDailyLog({
      projectId: project.id,
      ...logForm,
    });
    setLogForm({
      date: getTodayISO(),
      workSummary: '',
      measurementNote: '',
      issuesOrRemarks: '',
    });
  };

  const SUB_TABS: { id: ProjectDetailSubTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { id: 'team', label: `Workers (${assignedCount})`, icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'attendance', label: 'Attendance', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
    { id: 'expenses', label: `Expenses (${projectExpensesCount})`, icon: <Receipt className="w-3.5 h-3.5" /> },
    { id: 'payments', label: 'Payments', icon: <IndianRupee className="w-3.5 h-3.5" /> },
  ];

  const categoryRows = [
    { name: 'Labor / Mazdoori', amount: summary.laborCost, color: 'bg-emerald-500' },
    { name: 'Material (Cement, Reti, Gitti, Eent)', amount: summary.materialCost, color: 'bg-sky-500' },
    { name: 'Dhulai', amount: summary.dhulaiCost, color: 'bg-amber-500' },
    { name: 'Transportation / Bhada', amount: summary.transportCost, color: 'bg-indigo-500' },
    { name: 'Machine, Safai & Misc', amount: summary.otherExpenseCost, color: 'bg-violet-500' },
  ];

  const projectLogs = data.dailyLogs
    .filter((l) => l.projectId === project.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-4">
      {/* Project Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> All Projects
          </button>
          <button
            type="button"
            onClick={() => onEditProject(project)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Edit3 className="w-3.5 h-3.5" /> Edit Project
          </button>
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
              {project.code}
            </span>
            <Badge tone="indigo">{project.workType}</Badge>
            <Badge tone={project.status === 'Completed' ? 'emerald' : 'sky'}>{project.status}</Badge>
            <Badge
              tone={
                summary.varianceStatus === 'overbudget' || summary.varianceStatus === 'critical'
                  ? 'rose'
                  : summary.varianceStatus === 'warning'
                    ? 'amber'
                    : 'emerald'
              }
            >
              {summary.budgetUsedPct.toFixed(0)}% Budget Used
            </Badge>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-2">{project.name}</h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />{' '}
              {project.village
                ? `${project.village}${project.ward ? ` • ${project.ward}` : ''}`
                : project.ward || project.gramSabha}
            </span>
            <span>Scheme: {project.scheme}</span>
            <span className="inline-flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5" /> {project.supervisorName || 'No supervisor'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> {formatDateIN(project.startDate)} →{' '}
              {formatDateIN(project.targetEndDate)}
            </span>
          </div>
        </div>

        {/* Sub-Tabs Navigation */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-slate-100 pb-0.5">
          {SUB_TABS.map((t) => {
            const active = activeSubTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors shrink-0 ${
                  active
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Mobile Quick-Jump Actions */}
        {activeSubTab === 'overview' && (
          <div className="grid grid-cols-2 gap-2 sm:hidden pt-1">
            <button
              type="button"
              onClick={() => onChangeSubTab('attendance')}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-xs"
            >
              <ClipboardCheck className="w-4 h-4" /> Mark Attendance
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('expenses')}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-orange-600 text-white text-xs font-bold shadow-xs"
            >
              <Receipt className="w-4 h-4" /> Add / View Bills
            </button>
          </div>
        )}
      </div>

      {/* Sub-Tab Content */}
      {activeSubTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard
              label="Sanctioned Budget"
              value={formatINR(summary.budget)}
              sub={project.scheme}
              icon={<IndianRupee className="w-5 h-5" />}
              tone="sky"
            />
            <StatCard
              label="Total Running Cost"
              value={formatINR(summary.totalRunningCost)}
              sub={`${summary.budgetUsedPct.toFixed(1)}% utilized`}
              icon={<Receipt className="w-5 h-5" />}
              tone={summary.budgetUsedPct > 90 ? 'rose' : 'emerald'}
            />
            <StatCard
              label={summary.varianceAmount >= 0 ? 'Budget Remaining' : 'Budget Overrun'}
              value={formatINR(Math.abs(summary.varianceAmount))}
              sub={summary.varianceAmount >= 0 ? 'Safe balance' : 'Exceeded budget'}
              icon={<LayoutGrid className="w-5 h-5" />}
              tone={summary.varianceAmount >= 0 ? 'emerald' : 'rose'}
            />
            <StatCard
              label="Pending Dues (Baaki)"
              value={formatINR(summary.totalPendingDues)}
              sub={`Paid: ${formatINR(summary.totalPaidOut)}`}
              icon={<IndianRupee className="w-5 h-5" />}
              tone={summary.totalPendingDues > 0 ? 'amber' : 'emerald'}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Category Cost Breakdown & Progress Slider */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
              <h3 className="text-base font-bold text-slate-900">
                Category-wise Cost & Physical Progress
              </h3>

              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Physical Work Progress</span>
                  <span>{project.physicalProgress}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={project.physicalProgress}
                  onChange={(e) =>
                    onUpdateProject(project.id, { physicalProgress: Number(e.target.value) })
                  }
                  className="w-full accent-orange-600"
                />
                {(project.targetMeasure || project.achievedMeasure) && (
                  <p className="text-xs text-slate-500 mt-1">
                    {project.achievedMeasure || '—'} / {project.targetMeasure || '—'}
                  </p>
                )}
              </div>

              {/* Project Khacchar Dhulai Rate (shown only once set) */}
              {project.khaccharRate ? (
                <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-900">
                      Khacchar Dhulai Rate (This Project)
                    </span>
                    <Badge tone="amber">
                      {formatINR(project.khaccharRate)} / {project.khaccharRateUnit || 'Chakkar'}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={project.khaccharRate ?? ''}
                      onChange={(e) => {
                        const val = sanitizeIntegerInput(e.target.value);
                        onUpdateProject(project.id, {
                          khaccharRate: val === '' || Number(val) <= 0 ? undefined : Number(val),
                        });
                      }}
                      placeholder="Rate ₹ (e.g. 120)"
                      className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-bold"
                    />
                    <select
                      value={project.khaccharRateUnit ?? 'Per Chakkar / Trip'}
                      onChange={(e) =>
                        onUpdateProject(project.id, { khaccharRateUnit: e.target.value })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
                    >
                      <option value="Per Chakkar / Trip">Per Chakkar / Trip</option>
                      <option value="Per Bag / Katta">Per Bag / Katta</option>
                      <option value="Per Mule Load">Per Mule Load</option>
                    </select>
                  </div>
                </div>
              ) : null}

              <div className="space-y-2.5">
                {categoryRows.map((cat) => {
                  const pct =
                    summary.totalRunningCost > 0
                      ? (cat.amount / summary.totalRunningCost) * 100
                      : 0;
                  return (
                    <div key={cat.name}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700">{cat.name}</span>
                        <span className="font-bold text-slate-900">
                          {formatINR(cat.amount)} ({pct.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${cat.color}`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Site Diary / Daily Work Progress */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-orange-600" /> Daily Site Diary
                </h3>
                <span className="text-xs text-slate-500">{projectLogs.length} entries</span>
              </div>

              <form
                onSubmit={handleSaveLog}
                className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    required
                    value={logForm.date}
                    onChange={(e) => setLogForm({ ...logForm, date: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  />
                  <input
                    type="text"
                    value={logForm.measurementNote}
                    onChange={(e) => setLogForm({ ...logForm, measurementNote: e.target.value })}
                    placeholder="Measurement (e.g., 35m poured)"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={logForm.workSummary}
                    onChange={(e) => setLogForm({ ...logForm, workSummary: e.target.value })}
                    placeholder="Today's work progress..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold shrink-0"
                  >
                    + Log
                  </button>
                </div>
              </form>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {projectLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    No site diary entries yet.
                  </p>
                ) : (
                  projectLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-xl border border-slate-200 flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-orange-700">
                            {formatDateIN(log.date)}
                          </span>
                          {log.measurementNote && <Badge tone="sky">{log.measurementNote}</Badge>}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-800 mt-1">{log.workSummary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteDailyLog(log.id)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === 'team' && (
        <ProjectTeamTab
          project={project}
          data={data}
          onAssignWorker={onAssignWorker}
          onUpdateAssignment={onUpdateAssignment}
          onUnassignWorker={onUnassignWorker}
          onAddWorker={onAddWorker}
          onAddWorkerPayment={onAddWorkerPayment}
          onUpdateVbGramWageRates={onUpdateVbGramWageRates}
        />
      )}

      {activeSubTab === 'attendance' && (
        <ProjectAttendanceTab
          project={project}
          data={data}
          onMarkAttendance={onMarkAttendance}
          onRemoveAttendance={onRemoveAttendance}
          onGoToTeam={() => onChangeSubTab('team')}
          onUpdateVbGramWageRates={onUpdateVbGramWageRates}
        />
      )}

      {activeSubTab === 'expenses' && (
        <ExpensesView
          data={data}
          selectedProjectId={project.id}
          onAddExpense={onAddExpense}
          onUpdateExpense={onUpdateExpense}
          onDeleteExpense={onDeleteExpense}
          onUpdateProject={onUpdateProject}
          openCreateModalSignal={openExpenseSignal}
        />
      )}

      {activeSubTab === 'payments' && (
        <PaymentsView
          data={data}
          selectedProjectId={project.id}
          onUpdateExpense={onUpdateExpense}
          onAddWorkerPayment={onAddWorkerPayment}
        />
      )}
    </div>
  );
};
