import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  IndianRupee,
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
  VbGramWageRates,
  VbGramWorkerType,
  Worker,
  WorkerCaste,
  WorkerGender,
  WorkerPayment,
  WorkerRole,
} from '../types';
import { computeWorkerLedger } from '../utils/calculations';
import { formatINR, getTodayISO } from '../utils/format';
import { getDropdownOptions, getVillageWardOptions } from '../utils/lists';
import { sanitizeIntegerInput } from '../utils/validation';
import { VB_CASTES, VB_GENDERS } from '../utils/vbWorkerImport';
import {
  getVbGramWageRates,
  getVbGramWorkerWage,
  isEkycDone,
  isVbGramProject,
  isVbGramWorker,
} from '../utils/workers';
import { VbWageRatesModal } from './VbWageRatesModal';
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
  onUpdateVbGramWageRates?: (
    rates: VbGramWageRates,
    options?: { syncExistingAttendance?: boolean }
  ) => void;
}

export const ProjectTeamTab: React.FC<ProjectTeamTabProps> = ({
  project,
  data,
  onAssignWorker,
  onUpdateAssignment,
  onUnassignWorker,
  onAddWorker,
  onAddWorkerPayment,
  onUpdateVbGramWageRates,
}) => {
  const [wageModalOpen, setWageModalOpen] = useState(false);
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
  const [quickVbForm, setQuickVbForm] = useState<{
    village: string;
    ward: string;
    headOfHouseholdName: string;
    caste: WorkerCaste;
    name: string;
    fatherHusbandName: string;
    gender: WorkerGender;
    jobCardNumber: string;
    disabled: boolean;
    vbWorkerType: VbGramWorkerType;
    ekycStatus: 'Done' | 'Pending';
    ekycDoneBy: string;
    ekycDoneOn: string;
  }>({
    village: project.village || 'Diusi',
    ward: project.ward || '',
    headOfHouseholdName: '',
    caste: 'General',
    name: '',
    fatherHusbandName: '',
    gender: 'Male',
    jobCardNumber: '',
    disabled: false,
    vbWorkerType: 'Unskilled',
    ekycStatus: 'Pending',
    ekycDoneBy: '',
    ekycDoneOn: '',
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

  const isVbProject = useMemo(
    () => isVbGramProject(project, data.workPlans),
    [project, data.workPlans]
  );

  const availableRoles = useMemo(() => getDropdownOptions(data, 'workerRoles'), [data]);
  const availableVillages = useMemo(() => getDropdownOptions(data, 'villages'), [data]);
  const pickerRoleOptions = useMemo(
    () => (isVbProject ? ['Skilled', 'Unskilled'] : availableRoles),
    [isVbProject, availableRoles]
  );
  const quickVbWards = useMemo(
    () => getVillageWardOptions(data, quickVbForm.village),
    [data, quickVbForm.village]
  );

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: projectAssignments.length };
    for (const r of pickerRoleOptions) counts[r] = 0;
    for (const a of projectAssignments) {
      counts[a.role] = (counts[a.role] || 0) + 1;
    }
    return counts;
  }, [projectAssignments, pickerRoleOptions]);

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
      .filter((w) => (isVbProject ? isVbGramWorker(w) : !isVbGramWorker(w)))
      .filter((w) => w.active || assignedWorkerIds.has(w.id))
      .filter((w) => {
        if (pickerRoleFilter === 'ALL') return true;
        if (isVbProject) {
          return (w.vbWorkerType ?? w.role) === pickerRoleFilter;
        }
        return w.role === pickerRoleFilter;
      })
      .filter((w) => {
        if (!q) return true;
        return (
          w.name.toLowerCase().includes(q) ||
          w.role.toLowerCase().includes(q) ||
          w.phone.toLowerCase().includes(q) ||
          (w.jobCardNumber ?? '').toLowerCase().includes(q) ||
          (w.headOfHouseholdName ?? '').toLowerCase().includes(q) ||
          (w.fatherHusbandName ?? '').toLowerCase().includes(q) ||
          (w.village ?? '').toLowerCase().includes(q) ||
          (w.ward ?? '').toLowerCase().includes(q)
        );
      });
  }, [data.workers, isVbProject, assignedWorkerIds, pickerRoleFilter, pickerSearch]);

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
    if (isVbProject) {
      if (!quickVbForm.name.trim() || !quickVbForm.jobCardNumber.trim()) return;
      const village = quickVbForm.village.trim();
      const ward = quickVbForm.ward.trim();
      const cleanName = quickVbForm.name.trim();
      const cleanHoh = quickVbForm.headOfHouseholdName.trim();
      const created = onAddWorker({
        workerCategory: 'vb-gram-g',
        name: cleanName,
        phone: '',
        role: quickVbForm.vbWorkerType,
        defaultDailyWage: getVbGramWorkerWage(data, quickVbForm.vbWorkerType),
        village,
        ward,
        villageOrWard: village && ward ? `${village} (${ward})` : village || ward,
        upiOrBank: '',
        headOfHouseholdName: cleanHoh,
        caste: quickVbForm.caste,
        fatherHusbandName: quickVbForm.fatherHusbandName.trim(),
        gender: quickVbForm.gender,
        jobCardNumber: quickVbForm.jobCardNumber.trim(),
        disabled: quickVbForm.disabled,
        vbWorkerType: quickVbForm.vbWorkerType,
        ekycStatus: quickVbForm.ekycStatus,
        ekycDoneBy: quickVbForm.ekycDoneBy.trim(),
        ekycDoneOn: quickVbForm.ekycDoneOn.trim(),
        headOfFamily: cleanHoh !== '' && cleanHoh.toLowerCase() === cleanName.toLowerCase(),
        assignedProjectIds: [project.id],
        active: true,
      });
      onAssignWorker({
        projectId: project.id,
        workerId: created.id,
        role: created.vbWorkerType ?? created.role,
        dailyWage: created.defaultDailyWage,
      });
      setQuickVbForm({
        village: project.village || 'Diusi',
        ward: project.ward || '',
        headOfHouseholdName: '',
        caste: 'General',
        name: '',
        fatherHusbandName: '',
        gender: 'Male',
        jobCardNumber: '',
        disabled: false,
        vbWorkerType: 'Unskilled',
        ekycStatus: 'Pending',
        ekycDoneBy: '',
        ekycDoneOn: '',
      });
      setQuickAddOpen(false);
      return;
    }

    if (!quickForm.name.trim()) return;
    const created = onAddWorker({
      workerCategory: 'regular',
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

      {/* VB-GRAM-G Wage Rate Banner */}
      {isVbProject && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 border bg-orange-50/70 border-orange-200 text-xs text-slate-800">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-bold inline-flex items-center gap-1 text-orange-800">
              <IndianRupee className="w-3.5 h-3.5" />
              VB-GRAM-G Labour Wage Rates:
            </span>
            <span>
              Skilled:{' '}
              <strong>{formatINR(getVbGramWageRates(data).skilledWage)}/day</strong>
            </span>
            <span>
              Unskilled:{' '}
              <strong>{formatINR(getVbGramWageRates(data).unskilledWage)}/day</strong>
            </span>
          </div>
          {onUpdateVbGramWageRates && (
            <button
              type="button"
              onClick={() => setWageModalOpen(true)}
              className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-xs shrink-0"
            >
              Set / Edit Wage Rates
            </button>
          )}
        </div>
      )}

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
        {pickerRoleOptions.filter((r) => (roleCounts[r] || 0) > 0).map((r) => (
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
                    {isVbGramWorker(worker) && worker.ekycStatus && (
                      <Badge tone={isEkycDone(worker.ekycStatus) ? 'emerald' : 'amber'}>
                        eKYC: {isEkycDone(worker.ekycStatus) ? 'Done' : 'Pending'}
                      </Badge>
                    )}
                    {isVbGramWorker(worker) && worker.disabled && (
                      <Badge tone="rose">Disabled</Badge>
                    )}
                    {isVbGramWorker(worker) && (worker.headOfHouseholdName || worker.headOfFamily) && (
                      <Badge tone="sky">
                        HOH: {worker.headOfHouseholdName || worker.name}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isVbGramWorker(worker) && worker.jobCardNumber && (
                      <>
                        Job Card: <b className="font-mono text-slate-800">{worker.jobCardNumber}</b>
                        {' • '}
                      </>
                    )}
                    Project Wage: <b className="text-slate-800">{formatINR(assignment.dailyWage)}/day</b>
                    {worker.villageOrWard ? ` • ${worker.villageOrWard}` : ''}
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
        title={
          isVbProject
            ? `Assign VB-GRAM-G Workers — ${project.code}`
            : `Assign Workers — ${project.code}`
        }
        subtitle={
          isVbProject
            ? 'Showing Job Card workers strictly from VB-GRAM-G Worker Database'
            : 'Filter Regular Master Worker Database by role and toggle workers for this project'
        }
        maxWidth="max-w-2xl"
      >
        <div className="space-y-3">
          <div
            className={`rounded-xl px-3 py-2 text-xs font-semibold border ${
              isVbProject
                ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            {isVbProject
              ? 'VB-GRAM-G Project Active: Yahan sirf VB-GRAM-G Worker Database ke registered Job Card workers dikh rahe hain (Regular workers excluded).'
              : 'Regular Project Active: Yahan Regular Master Worker Database ke workers dikh rahe hain.'}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder={
                  isVbProject
                    ? 'Search Worker Naam, Job Card No., Village...'
                    : 'Search master workers...'
                }
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => setQuickAddOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              {isVbProject ? 'New VB-GRAM-G Worker' : 'New Master Worker'}
            </button>
          </div>

          {quickAddOpen &&
            (isVbProject ? (
              <form
                onSubmit={handleQuickCreateAndAssign}
                className="bg-orange-50/70 border border-orange-200 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                <select
                  value={quickVbForm.village}
                  onChange={(e) => {
                    const v = e.target.value;
                    const ws = getVillageWardOptions(data, v);
                    setQuickVbForm({
                      ...quickVbForm,
                      village: v,
                      ward: ws.length === 1 ? ws[0] : '',
                    });
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option value="">Select Village *</option>
                  {availableVillages.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
                <select
                  value={quickVbForm.ward}
                  onChange={(e) => setQuickVbForm({ ...quickVbForm, ward: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option value="">Select Ward</option>
                  {quickVbWards.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Head of HouseHold - Name"
                  value={quickVbForm.headOfHouseholdName}
                  onChange={(e) =>
                    setQuickVbForm({ ...quickVbForm, headOfHouseholdName: e.target.value })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Name of Applicant *"
                  value={quickVbForm.name}
                  onChange={(e) => setQuickVbForm({ ...quickVbForm, name: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                />
                <input
                  type="text"
                  placeholder="Father/Husband Name"
                  value={quickVbForm.fatherHusbandName}
                  onChange={(e) =>
                    setQuickVbForm({ ...quickVbForm, fatherHusbandName: e.target.value })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Job card number *"
                  value={quickVbForm.jobCardNumber}
                  onChange={(e) =>
                    setQuickVbForm({ ...quickVbForm, jobCardNumber: e.target.value })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white font-mono"
                />
                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    value={quickVbForm.caste}
                    onChange={(e) =>
                      setQuickVbForm({ ...quickVbForm, caste: e.target.value as WorkerCaste })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    {VB_CASTES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={quickVbForm.gender}
                    onChange={(e) =>
                      setQuickVbForm({ ...quickVbForm, gender: e.target.value as WorkerGender })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    {VB_GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <select
                    value={quickVbForm.disabled ? 'Yes' : 'No'}
                    onChange={(e) =>
                      setQuickVbForm({ ...quickVbForm, disabled: e.target.value === 'Yes' })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    <option value="No">Dis: No</option>
                    <option value="Yes">Dis: Yes</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={quickVbForm.vbWorkerType}
                    onChange={(e) =>
                      setQuickVbForm({
                        ...quickVbForm,
                        vbWorkerType: e.target.value as VbGramWorkerType,
                      })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    <option value="Skilled">Skilled</option>
                    <option value="Unskilled">Unskilled</option>
                  </select>
                  <select
                    value={quickVbForm.ekycStatus}
                    onChange={(e) => {
                      const next = e.target.value as 'Done' | 'Pending';
                      setQuickVbForm({
                        ...quickVbForm,
                        ekycStatus: next,
                        ekycDoneOn:
                          next === 'Done' && !quickVbForm.ekycDoneOn
                            ? getTodayISO()
                            : quickVbForm.ekycDoneOn,
                      });
                    }}
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    <option value="Done">eKYC: Done</option>
                    <option value="Pending">eKYC: Pending</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    placeholder="eKYC Done By"
                    value={quickVbForm.ekycDoneBy}
                    onChange={(e) =>
                      setQuickVbForm({ ...quickVbForm, ekycDoneBy: e.target.value })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  />
                  <input
                    type="date"
                    value={quickVbForm.ekycDoneOn}
                    onChange={(e) =>
                      setQuickVbForm({ ...quickVbForm, ekycDoneOn: e.target.value })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  />
                </div>
                <button
                  type="submit"
                  className="sm:col-span-3 px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold"
                >
                  Save to VB-GRAM-G Database &amp; Assign
                </button>
              </form>
            ) : (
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
                  onChange={(e) =>
                    setQuickForm({ ...quickForm, role: e.target.value as WorkerRole })
                  }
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
                  Create &amp; Assign
                </button>
              </form>
            ))}

          {/* Role Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['ALL', ...pickerRoleOptions] as const).map((r) => (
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
                {r === 'ALL' ? (isVbProject ? 'All Types' : 'All Roles') : r}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {pickerWorkers.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">
                {isVbProject
                  ? 'No VB-GRAM-G workers found. Add workers in Workers -> VB-GRAM-G Workers or click "+ New VB-GRAM-G Worker" above.'
                  : 'No master workers found in this role. Use "+ New Master Worker" above or the Workers tab.'}
              </p>
            ) : (
              pickerWorkers.map((w) => {
                const isAssigned = assignedWorkerIds.has(w.id);
                const roleLabel = isVbProject ? w.vbWorkerType ?? w.role : w.role;
                return (
                  <div
                    key={w.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                      isAssigned
                        ? 'bg-emerald-50/60 border-emerald-300'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm text-slate-900">{w.name}</span>
                        <Badge tone="indigo">{roleLabel}</Badge>
                        {isVbProject && w.ekycStatus && (
                          <Badge tone={isEkycDone(w.ekycStatus) ? 'emerald' : 'amber'}>
                            eKYC: {isEkycDone(w.ekycStatus) ? 'Done' : 'Pending'}
                          </Badge>
                        )}
                        {isVbProject && w.disabled && (
                          <Badge tone="rose">Disabled</Badge>
                        )}
                        {isVbProject && (w.headOfHouseholdName || w.headOfFamily) && (
                          <Badge tone="sky">
                            HOH: {w.headOfHouseholdName || w.name}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isVbProject ? (
                          <>
                            Job Card:{' '}
                            <b className="font-mono text-slate-800">{w.jobCardNumber || '—'}</b>
                            {w.villageOrWard ? ` • ${w.villageOrWard}` : ''}
                          </>
                        ) : (
                          <>
                            Default Wage: <b>{formatINR(w.defaultDailyWage)}/day</b>
                            {w.villageOrWard ? ` • ${w.villageOrWard}` : ''}
                          </>
                        )}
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
                            role: roleLabel,
                            dailyWage: isVbProject
                              ? getVbGramWorkerWage(data, w.vbWorkerType ?? roleLabel) ||
                                w.defaultDailyWage
                              : w.defaultDailyWage,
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
                  {pickerRoleOptions.map((r) => (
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

      {onUpdateVbGramWageRates && (
        <VbWageRatesModal
          open={wageModalOpen}
          onClose={() => setWageModalOpen(false)}
          currentRates={getVbGramWageRates(data)}
          onSave={onUpdateVbGramWageRates}
        />
      )}
    </div>
  );
};
