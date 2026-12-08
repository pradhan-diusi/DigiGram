import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Plus,
  Search,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  DigiGramData,
  PaymentMode,
  Project,
  ProjectAssignment,
  Worker,
  WorkerPayment,
  WorkerRole,
} from '../types';
import { computeWorkerLedger } from '../utils/calculations';
import { formatINR, getTodayISO } from '../utils/format';
import { getDropdownOptions } from '../utils/lists';
import { sanitizeIntegerInput } from '../utils/validation';
import { Badge, Modal } from './ui/Primitives';

interface ProjectTeamTabProps {
  project: Project;
  data: DigiGramData;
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
  onAddWorkerPayment: (p: Omit<WorkerPayment, 'id'>) => void;
}

export const ProjectTeamTab: React.FC<ProjectTeamTabProps> = ({
  project,
  data,
  onAssignWorker,
  onUpdateAssignment,
  onUnassignWorker,
  onAddWorker,
  onAddWorkerPayment,
}) => {
  const [roleFilter, setRoleFilter] = useState<WorkerRole | 'ALL'>('ALL');
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [pickerRoleFilter, setPickerRoleFilter] = useState<WorkerRole | 'ALL'>('ALL');
  const [pickerSearch, setPickerSearch] = useState('');

  // Customizing role/wage for an assigned worker
  const [editingMember, setEditingMember] = useState<{
    worker: Worker;
    assignment: ProjectAssignment;
  } | null>(null);
  const [editRole, setEditRole] = useState<WorkerRole>('Mazdoor');
  const [editWage, setEditWage] = useState(450);

  // Quick new master worker & assign directly
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickForm, setQuickForm] = useState({
    name: '',
    role: 'Mazdoor' as WorkerRole,
    defaultDailyWage: 450,
    phone: '',
  });

  // Pay Wage Modal
  const [payTarget, setPayTarget] = useState<{
    worker: Worker;
    due: number;
  } | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payDate, setPayDate] = useState(getTodayISO());
  const [payMode, setPayMode] = useState<Exclude<PaymentMode, 'Credit / Udhar'>>('Cash');
  const [payNotes, setPayNotes] = useState('');

  const workerMap = useMemo(() => new Map(data.workers.map((w) => [w.id, w])), [data.workers]);

  const projectAssignments = useMemo(
    () => data.assignments.filter((a) => a.projectId === project.id),
    [data.assignments, project.id]
  );

  const assignedWorkerIds = useMemo(
    () => new Set(projectAssignments.map((a) => a.workerId)),
    [projectAssignments]
  );

  const availableRoles = useMemo(() => getDropdownOptions(data, 'workerRoles'), [data]);

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: projectAssignments.length };
    for (const r of availableRoles) counts[r] = 0;
    for (const a of projectAssignments) {
      counts[a.role] = (counts[a.role] || 0) + 1;
    }
    return counts;
  }, [projectAssignments]);

  const teamMembers = useMemo(() => {
    return projectAssignments
      .filter((a) => (roleFilter === 'ALL' ? true : a.role === roleFilter))
      .map((assignment) => {
        const worker = workerMap.get(assignment.workerId);
        if (!worker) return null;
        const ledger = computeWorkerLedger(
          worker,
          project.id,
          data.attendance,
          data.workerPayments
        );
        return { assignment, worker, ledger };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [projectAssignments, roleFilter, workerMap, project.id, data.attendance, data.workerPayments]);

  const pickerWorkers = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return data.workers
      .filter((w) => w.active || assignedWorkerIds.has(w.id))
      .filter((w) => (pickerRoleFilter === 'ALL' ? true : w.role === pickerRoleFilter))
      .filter((w) => {
        if (!q) return true;
        return (
          w.name.toLowerCase().includes(q) ||
          w.role.toLowerCase().includes(q) ||
          w.phone.toLowerCase().includes(q)
        );
      });
  }, [data.workers, assignedWorkerIds, pickerRoleFilter, pickerSearch]);

  const openEditMember = (worker: Worker, assignment: ProjectAssignment) => {
    setEditingMember({ worker, assignment });
    setEditRole(assignment.role);
    setEditWage(assignment.dailyWage);
  };

  const handleSaveMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    onUpdateAssignment(project.id, editingMember.worker.id, {
      role: editRole,
      dailyWage: editWage,
    });
    setEditingMember(null);
  };

  const handleQuickCreateAndAssign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickForm.name.trim()) return;
    const created = onAddWorker({
      name: quickForm.name.trim(),
      phone: quickForm.phone,
      role: quickForm.role,
      defaultDailyWage: quickForm.defaultDailyWage,
      villageOrWard: '',
      upiOrBank: '',
      assignedProjectIds: [project.id],
      active: true,
    });
    onAssignWorker({
      projectId: project.id,
      workerId: created.id,
      role: created.role,
      dailyWage: created.defaultDailyWage,
    });
    setQuickForm({ name: '', role: 'Mazdoor', defaultDailyWage: 450, phone: '' });
    setQuickAddOpen(false);
  };

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget || payAmount <= 0) return;
    onAddWorkerPayment({
      projectId: project.id,
      workerId: payTarget.worker.id,
      date: payDate,
      amount: payAmount,
      paymentType: payAmount >= payTarget.due && payTarget.due > 0 ? 'Final Settlement' : 'Wage Payout',
      mode: payMode,
      referenceNo: '',
      notes: payNotes,
    });
    setPayTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900">
            Assigned Project Team ({projectAssignments.length})
          </h3>
          <p className="text-xs text-slate-500">
            Assign workers from Master Database role-wise & set project wage rate
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAssignModalOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold shadow-xs"
        >
          <UserPlus className="w-4 h-4" /> Assign Workers from Master
        </button>
      </div>

      {/* Role Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setRoleFilter('ALL')}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap ${
            roleFilter === 'ALL'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          All Team ({roleCounts.ALL})
        </button>
        {availableRoles.filter((r) => (roleCounts[r] || 0) > 0).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRoleFilter(r)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap ${
              roleFilter === r
                ? 'bg-orange-600 text-white border-orange-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {r} ({roleCounts[r]})
          </button>
        ))}
      </div>

      {/* Team Cards */}
      {teamMembers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No workers assigned to this project yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Click "Assign Workers from Master" to select Rajmistri, Mazdoor, Beldar or Supervisor for this work.
          </p>
          <button
            type="button"
            onClick={() => setAssignModalOpen(true)}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold"
          >
            <UserPlus className="w-4 h-4" /> Assign Workers Now
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {teamMembers.map(({ assignment, worker, ledger }) => (
            <div
              key={assignment.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-bold text-slate-900 text-sm sm:text-base">
                      {worker.name}
                    </h4>
                    <Badge tone="indigo">{assignment.role}</Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Project Wage: <b className="text-slate-800">{formatINR(assignment.dailyWage)}/day</b>
                    {worker.phone ? ` • ${worker.phone}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditMember(worker, assignment)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    title="Change project role or daily wage"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onUnassignWorker(project.id, worker.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="Unassign from project"
                  >
                    <UserMinus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 mt-3 bg-slate-50 rounded-xl p-2.5 text-center border border-slate-100">
                <div>
                  <span className="text-[11px] text-slate-500 block">Days</span>
                  <span className="text-xs sm:text-sm font-bold text-slate-900">
                    {ledger.totalEquivalentDays}d
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">Earned</span>
                  <span className="text-xs sm:text-sm font-bold text-slate-900">
                    {formatINR(ledger.totalEarned)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">Paid</span>
                  <span className="text-xs sm:text-sm font-bold text-emerald-700">
                    {formatINR(ledger.totalPaid)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">Baaki</span>
                  <span
                    className={`text-xs sm:text-sm font-bold ${
                      ledger.balanceDue > 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatINR(Math.max(0, ledger.balanceDue))}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setPayTarget({ worker, due: ledger.balanceDue });
                    setPayAmount(ledger.balanceDue > 0 ? ledger.balanceDue : assignment.dailyWage);
                    setPayDate(getTodayISO());
                    setPayMode('Cash');
                    setPayNotes('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  {ledger.balanceDue > 0 ? 'Pay Wage' : 'Give Advance'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Assign Workers from Master Modal (Role-wise picker) */}
      <Modal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title={`Assign Workers — ${project.code}`}
        subtitle="Filter Master Worker Database by role and toggle workers for this project"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Search master workers..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => setQuickAddOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
            >
              <Plus className="w-3.5 h-3.5" /> New Master Worker
            </button>
          </div>

          {quickAddOpen && (
            <form
              onSubmit={handleQuickCreateAndAssign}
              className="bg-orange-50/70 border border-orange-200 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-4 gap-2"
            >
              <input
                type="text"
                required
                placeholder="Worker Name *"
                value={quickForm.name}
                onChange={(e) => setQuickForm({ ...quickForm, name: e.target.value })}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <select
                value={quickForm.role}
                onChange={(e) => setQuickForm({ ...quickForm, role: e.target.value as WorkerRole })}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              >
                {availableRoles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="Daily Wage ₹"
                value={quickForm.defaultDailyWage || ''}
                onChange={(e) => {
                  const clean = sanitizeIntegerInput(e.target.value);
                  setQuickForm({
                    ...quickForm,
                    defaultDailyWage: clean === '' ? 0 : Number(clean),
                  });
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold"
              >
                Create & Assign
              </button>
            </form>
          )}

          {/* Role Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['ALL', ...availableRoles] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setPickerRoleFilter(r)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border whitespace-nowrap ${
                  pickerRoleFilter === r
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {r === 'ALL' ? 'All Roles' : r}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {pickerWorkers.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">
                No master workers found in this role. Use "+ New Master Worker" above or the Workers tab.
              </p>
            ) : (
              pickerWorkers.map((w) => {
                const isAssigned = assignedWorkerIds.has(w.id);
                return (
                  <div
                    key={w.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                      isAssigned
                        ? 'bg-emerald-50/60 border-emerald-300'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">{w.name}</span>
                        <Badge tone="indigo">{w.role}</Badge>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Default Wage: <b>{formatINR(w.defaultDailyWage)}/day</b>
                        {w.villageOrWard ? ` • ${w.villageOrWard}` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (isAssigned) {
                          onUnassignWorker(project.id, w.id);
                        } else {
                          onAssignWorker({
                            projectId: project.id,
                            workerId: w.id,
                            role: w.role,
                            dailyWage: w.defaultDailyWage,
                          });
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                        isAssigned
                          ? 'bg-emerald-600 text-white hover:bg-rose-600'
                          : 'bg-slate-900 text-white hover:bg-orange-600'
                      }`}
                    >
                      {isAssigned ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Assigned
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" /> Assign
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      {/* Edit Project Role & Wage Modal */}
      <Modal
        open={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        title={editingMember ? `Role & Wage — ${editingMember.worker.name}` : ''}
        subtitle={`Customize role & daily wage specifically for ${project.code}`}
      >
        {editingMember && (
          <form onSubmit={handleSaveMember} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Role in This Project
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as WorkerRole)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {availableRoles.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Project Daily Wage (₹/day)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={editWage || ''}
                  onChange={(e) => {
                    const clean = sanitizeIntegerInput(e.target.value);
                    setEditWage(clean === '' ? 0 : Number(clean));
                  }}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-orange-400 text-sm font-bold"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white"
              >
                Update Team Member
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Pay Wage Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={payTarget ? `Pay Wage — ${payTarget.worker.name}` : ''}
        subtitle={`Project: ${project.code} — ${project.name}`}
      >
        {payTarget && (
          <form onSubmit={handlePaySubmit} className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 flex justify-between text-sm">
              <span>Project Balance Due (Baaki):</span>
              <span className="font-bold text-rose-600">
                {formatINR(Math.max(0, payTarget.due))}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={payAmount || ''}
                  onChange={(e) => {
                    const clean = sanitizeIntegerInput(e.target.value);
                    setPayAmount(clean === '' ? 0 : Number(clean));
                  }}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-orange-400 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mode</label>
                <select
                  value={payMode}
                  onChange={(e) =>
                    setPayMode(e.target.value as Exclude<PaymentMode, 'Credit / Udhar'>)
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="PFMS">PFMS</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <input
              type="text"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              placeholder="Notes (optional)"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white"
              >
                Confirm Payout
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
