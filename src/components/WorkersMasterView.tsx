import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  IdCard,
  IndianRupee,
  LayoutGrid,
  Phone,
  Search,
  Store,
  Table2,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  type DigiGramData,
  type ManagedListKey,
  type PaymentMode,
  type VbGramWageRates,
  type Vendor,
  type Worker,
  type WorkerPayment,
  type WorkerRole,
} from '../types';
import { computeWorkerLedger } from '../utils/calculations';
import { formatDateIN, formatINR, getTodayISO } from '../utils/format';
import { getDropdownOptions, getVillageWardOptions } from '../utils/lists';
import { isVbGramWorker } from '../utils/workers';
import {
  sanitizeAccountNumber,
  sanitizeIFSC,
  sanitizeIntegerInput,
  sanitizePhoneInput,
  validateAccountNumber,
  validateIFSC,
  validatePhone10,
} from '../utils/validation';
import { DropdownEditorModal } from './DropdownEditorModal';
import { Badge, Modal, StatCard } from './ui/Primitives';
import { VbGramWorkersSection } from './VbGramWorkersSection';
import { VendorsMasterSection } from './VendorsMasterSection';

interface WorkersMasterViewProps {
  data: DigiGramData;
  onAddWorker: (w: Omit<Worker, 'id'>) => Worker;
  onImportVbWorkersBulk?: (
    incoming: Array<Omit<Worker, 'id'>>,
    mode?: 'upsert' | 'skipDuplicates'
  ) => { added: number; updated: number };
  onUpdateVbGramWageRates?: (
    rates: VbGramWageRates,
    options?: { syncExistingAttendance?: boolean }
  ) => void;
  onUpdateWorker: (id: string, patch: Partial<Worker>) => void;
  onDeleteWorker: (id: string) => void;
  onAddWorkerPayment: (p: Omit<WorkerPayment, 'id'>) => void;
  onAddVendor: (v: Omit<Vendor, 'id'>) => Vendor;
  onUpdateVendor: (id: string, patch: Partial<Vendor>) => void;
  onDeleteVendor: (id: string) => void;
  onAddCustomVillage: (name: string) => void;
  onAddCustomVillageWard: (village: string, ward: string) => void;
  onAddCustomBank: (name: string) => void;
  onSaveManagedList: (
    key: ManagedListKey,
    nextItems: string[],
    renames?: Array<{ from: string; to: string }>
  ) => void;
  onSaveVillageWardsList: (
    village: string,
    nextWards: string[],
    renames?: Array<{ from: string; to: string }>
  ) => void;
}

export const WORKER_ROLES: WorkerRole[] = [
  'Mazdoor',
  'Rajmistri',
  'Beldar',
  'Safai Karmi',
  'Mate / Supervisor',
  'Driver / Operator',
  'Other',
];

const STATUS_LEDGER_BADGE: Record<
  'Paid' | 'Partial' | 'Pending' | 'Advance' | 'No Dues',
  'emerald' | 'amber' | 'rose' | 'sky' | 'slate'
> = {
  Paid: 'emerald',
  Partial: 'amber',
  Pending: 'rose',
  Advance: 'sky',
  'No Dues': 'slate',
};

export const WorkersMasterView: React.FC<WorkersMasterViewProps> = ({
  data,
  onAddWorker,
  onImportVbWorkersBulk,
  onUpdateVbGramWageRates,
  onUpdateWorker,
  onDeleteWorker,
  onAddWorkerPayment,
  onAddVendor,
  onUpdateVendor,
  onDeleteVendor,
  onAddCustomVillage,
  onAddCustomVillageWard,
  onAddCustomBank,
  onSaveManagedList,
  onSaveVillageWardsList,
}) => {
  const [masterSection, setMasterSection] = useState<'regular' | 'vb-gram-g' | 'vendors'>('regular');
  const [roleFilter, setRoleFilter] = useState<WorkerRole | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // Add / Edit Worker Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string>('');
  const [form, setForm] = useState<Omit<Worker, 'id'>>({
    name: '',
    phone: '',
    role: 'Mazdoor',
    defaultDailyWage: 450,
    villageOrWard: '',
    village: '',
    ward: '',
    upiOrBank: '',
    bankName: '',
    bankAccountNumber: '',
    ifscCode: '',
    assignedProjectIds: [],
    active: true,
  });

  const [addingCustomVillage, setAddingCustomVillage] = useState(false);
  const [customVillageInput, setCustomVillageInput] = useState('');
  const [addingCustomWard, setAddingCustomWard] = useState(false);
  const [customWardInput, setCustomWardInput] = useState('');
  const [addingCustomBank, setAddingCustomBank] = useState(false);
  const [customBankInput, setCustomBankInput] = useState('');

  const [listEditor, setListEditor] = useState<
    | { kind: 'list'; key: ManagedListKey; title: string }
    | { kind: 'wards'; village: string }
    | null
  >(null);

  const availableRoles = useMemo(() => getDropdownOptions(data, 'workerRoles'), [data]);
  const availableVillages = useMemo(() => getDropdownOptions(data, 'villages'), [data]);

  const availableWardsForVillage = useMemo(() => {
    const v = (form.village ?? '').trim();
    if (!v) return [];
    const list = getVillageWardOptions(data, v);
    const current = (form.ward ?? '').trim();
    if (current && !list.some((w) => w.toLowerCase() === current.toLowerCase())) {
      return [...list, current];
    }
    return list;
  }, [form.village, form.ward, data]);

  const availableBanks = useMemo(() => getDropdownOptions(data, 'banks'), [data]);

  // History & Pay Modal
  const [historyWorker, setHistoryWorker] = useState<Worker | null>(null);
  const [payTarget, setPayTarget] = useState<{
    worker: Worker;
    projectId: string;
    balanceDue: number;
  } | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payDate, setPayDate] = useState(getTodayISO());
  const [payType, setPayType] = useState<'Wage Payout' | 'Advance' | 'Final Settlement'>(
    'Wage Payout'
  );
  const [payMode, setPayMode] = useState<Exclude<PaymentMode, 'Credit / Udhar'>>('Cash');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const regularWorkers = useMemo(
    () => data.workers.filter((w) => !isVbGramWorker(w)),
    [data.workers]
  );
  const vbWorkers = useMemo(
    () => data.workers.filter(isVbGramWorker),
    [data.workers]
  );

  const projectMap = useMemo(
    () => new Map(data.projects.map((p) => [p.id, p])),
    [data.projects]
  );

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: regularWorkers.length };
    for (const r of availableRoles) counts[r] = 0;
    for (const w of regularWorkers) {
      counts[w.role] = (counts[w.role] || 0) + 1;
    }
    return counts;
  }, [regularWorkers, availableRoles]);

  const ledgers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return regularWorkers
      .filter((w) => (roleFilter === 'ALL' ? true : w.role === roleFilter))
      .filter((w) => {
        if (!q) return true;
        return (
          w.name.toLowerCase().includes(q) ||
          w.phone.toLowerCase().includes(q) ||
          w.villageOrWard.toLowerCase().includes(q) ||
          w.role.toLowerCase().includes(q)
        );
      })
      .map((w) => ({
        ledger: computeWorkerLedger(w, 'ALL', data.attendance, data.workerPayments),
        assignedProjects: data.assignments
          .filter((a) => a.workerId === w.id)
          .map((a) => ({
            assignment: a,
            project: projectMap.get(a.projectId),
          }))
          .filter((x) => Boolean(x.project)),
      }));
  }, [regularWorkers, data.attendance, data.workerPayments, data.assignments, roleFilter, search, projectMap]);

  const masterStats = useMemo(() => {
    let totalEarned = 0;
    let totalPaid = 0;
    for (const w of regularWorkers) {
      const l = computeWorkerLedger(w, 'ALL', data.attendance, data.workerPayments);
      totalEarned += l.totalEarned;
      totalPaid += l.totalPaid;
    }
    return {
      totalWorkers: regularWorkers.length,
      activeWorkers: regularWorkers.filter((w) => w.active).length,
      totalEarned,
      totalPending: Math.max(0, totalEarned - totalPaid),
    };
  }, [regularWorkers, data.attendance, data.workerPayments]);

  const openNew = () => {
    setEditingId(null);
    setFormError('');
    setAddingCustomVillage(false);
    setCustomVillageInput('');
    setAddingCustomWard(false);
    setCustomWardInput('');
    setAddingCustomBank(false);
    setCustomBankInput('');
    setForm({
      name: '',
      phone: '',
      role: 'Mazdoor',
      defaultDailyWage: 450,
      villageOrWard: '',
      village: '',
      ward: '',
      upiOrBank: '',
      bankName: '',
      bankAccountNumber: '',
      ifscCode: '',
      assignedProjectIds: [],
      active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (w: Worker) => {
    setEditingId(w.id);
    setFormError('');
    setAddingCustomVillage(false);
    setCustomVillageInput('');
    setAddingCustomWard(false);
    setCustomWardInput('');
    setAddingCustomBank(false);
    setCustomBankInput('');
    setForm({
      name: w.name,
      phone: w.phone,
      role: w.role,
      defaultDailyWage: w.defaultDailyWage,
      villageOrWard: w.villageOrWard,
      village: w.village ?? '',
      ward: w.ward ?? '',
      upiOrBank: w.upiOrBank,
      bankName: w.bankName ?? '',
      bankAccountNumber: w.bankAccountNumber ?? '',
      ifscCode: w.ifscCode ?? '',
      assignedProjectIds: w.assignedProjectIds,
      active: w.active,
    });
    setModalOpen(true);
  };

  const handleWorkerVillageChange = (village: string) => {
    const wards = getVillageWardOptions(data, village);
    const nextWard = wards.length === 1 ? wards[0] : wards.includes(form.ward ?? '') ? form.ward ?? '' : '';
    setForm((prev) => ({
      ...prev,
      village,
      ward: nextWard,
    }));
    setFormError('');
  };

  const handleSaveCustomVillage = () => {
    const clean = customVillageInput.trim();
    if (!clean) return;
    onAddCustomVillage(clean);
    setForm((prev) => ({ ...prev, village: clean, ward: '' }));
    setCustomVillageInput('');
    setAddingCustomVillage(false);
  };

  const handleSaveCustomWard = () => {
    const cleanW = customWardInput.trim();
    const cleanV = (form.village ?? '').trim();
    if (!cleanW) return;
    if (cleanV) {
      onAddCustomVillageWard(cleanV, cleanW);
    }
    setForm((prev) => ({ ...prev, ward: cleanW }));
    setCustomWardInput('');
    setAddingCustomWard(false);
  };

  const handleSaveCustomBank = () => {
    const clean = customBankInput.trim();
    if (!clean) return;
    onAddCustomBank(clean);
    setForm((prev) => ({ ...prev, bankName: clean }));
    setCustomBankInput('');
    setAddingCustomBank(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Worker name is required.');
      return;
    }
    if (!Number.isFinite(form.defaultDailyWage) || form.defaultDailyWage <= 0) {
      setFormError('Default daily wage must be greater than ₹0.');
      return;
    }
    const phoneErr = validatePhone10(form.phone, false);
    if (phoneErr) {
      setFormError(phoneErr);
      return;
    }

    let finalVillage = (form.village ?? '').trim();
    if (addingCustomVillage && customVillageInput.trim()) {
      finalVillage = customVillageInput.trim();
      onAddCustomVillage(finalVillage);
    }

    let finalWard = (form.ward ?? '').trim();
    if (addingCustomWard && customWardInput.trim()) {
      finalWard = customWardInput.trim();
      if (finalVillage) {
        onAddCustomVillageWard(finalVillage, finalWard);
      }
    }

    let finalBankName = (form.bankName ?? '').trim();
    if (addingCustomBank && customBankInput.trim()) {
      finalBankName = customBankInput.trim();
      onAddCustomBank(finalBankName);
    }

    const cleanAcc = sanitizeAccountNumber(form.bankAccountNumber ?? '');
    const accErr = validateAccountNumber(cleanAcc);
    if (accErr) {
      setFormError(accErr);
      return;
    }

    const cleanIfsc = sanitizeIFSC(form.ifscCode ?? '');
    const ifscErr = validateIFSC(cleanIfsc);
    if (ifscErr) {
      setFormError(ifscErr);
      return;
    }

    const combinedLocation =
      finalVillage && finalWard
        ? `${finalVillage} (${finalWard})`
        : finalVillage || finalWard || form.villageOrWard;

    const payload: Omit<Worker, 'id'> = {
      ...form,
      workerCategory: form.workerCategory ?? 'regular',
      name: form.name.trim(),
      phone: sanitizePhoneInput(form.phone),
      village: finalVillage,
      ward: finalWard,
      villageOrWard: combinedLocation,
      bankName: finalBankName,
      bankAccountNumber: cleanAcc,
      ifscCode: cleanIfsc,
    };
    if (editingId) {
      onUpdateWorker(editingId, payload);
    } else {
      onAddWorker(payload);
    }
    setModalOpen(false);
  };

  const openPayModal = (worker: Worker, balanceDue: number) => {
    const firstAssigned = data.assignments.find((a) => a.workerId === worker.id)?.projectId;
    const pid = firstAssigned ?? data.projects[0]?.id ?? '';
    setPayTarget({ worker, projectId: pid, balanceDue });
    setPayAmount(balanceDue > 0 ? balanceDue : worker.defaultDailyWage);
    setPayDate(getTodayISO());
    setPayType(balanceDue > 0 ? 'Wage Payout' : 'Advance');
    setPayMode('Cash');
    setPayRef('');
    setPayNotes('');
  };

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget || !payTarget.projectId || payAmount <= 0) return;
    onAddWorkerPayment({
      projectId: payTarget.projectId,
      workerId: payTarget.worker.id,
      date: payDate,
      amount: payAmount,
      paymentType: payType,
      mode: payMode,
      referenceNo: payRef,
      notes: payNotes,
    });
    setPayTarget(null);
  };

  return (
    <div className="space-y-4">
      {/* Top Section Switcher: Regular Workers vs VB-GRAM-G Workers vs Vendors */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-3 shadow-xs">
        <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 gap-1 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setMasterSection('regular')}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
              masterSection === 'regular'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" /> Regular Workers ({regularWorkers.length})
          </button>
          <button
            type="button"
            onClick={() => setMasterSection('vb-gram-g')}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
              masterSection === 'vb-gram-g'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <IdCard className="w-4 h-4" /> VB-GRAM-G Workers ({vbWorkers.length})
          </button>
          <button
            type="button"
            onClick={() => setMasterSection('vendors')}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
              masterSection === 'vendors'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Store className="w-4 h-4" /> Vendors ({(data.vendors ?? []).length})
          </button>
        </div>
        <p className="text-xs text-slate-500 hidden lg:block">
          Separate Master Directories for Regular Workers, VB-GRAM-G Job Card Workers &amp; Vendors
        </p>
      </div>

      {masterSection === 'vendors' ? (
        <VendorsMasterSection
          data={data}
          onAddVendor={onAddVendor}
          onUpdateVendor={onUpdateVendor}
          onDeleteVendor={onDeleteVendor}
          onAddCustomVillage={onAddCustomVillage}
          onAddCustomVillageWard={onAddCustomVillageWard}
          onAddCustomBank={onAddCustomBank}
          onSaveManagedList={onSaveManagedList}
          onSaveVillageWardsList={onSaveVillageWardsList}
        />
      ) : masterSection === 'vb-gram-g' ? (
        <VbGramWorkersSection
          data={data}
          onAddWorker={onAddWorker}
          onImportVbWorkersBulk={onImportVbWorkersBulk}
          onUpdateVbGramWageRates={onUpdateVbGramWageRates}
          onUpdateWorker={onUpdateWorker}
          onDeleteWorker={onDeleteWorker}
          onAddCustomVillage={onAddCustomVillage}
          onAddCustomVillageWard={onAddCustomVillageWard}
          onOpenHistory={(w) => setHistoryWorker(w)}
          onOpenListEditor={(ed) => setListEditor(ed)}
        />
      ) : (
        <>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Regular Workers Master Database ({regularWorkers.length})
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Add workers once with role & daily wage, then assign them inside any project role-wise
          </p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="hidden md:inline-flex rounded-xl bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'table' ? 'bg-white text-orange-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" /> Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'cards' ? 'bg-white text-orange-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Cards
            </button>
          </div>
          <button
            type="button"
            onClick={openNew}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm shadow-xs"
          >
            <UserPlus className="w-4 h-4" />
            Add Master Worker
          </button>
        </div>
      </div>

      {/* Master Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Total Workers"
          value={String(masterStats.totalWorkers)}
          sub={`${masterStats.activeWorkers} active`}
          icon={<Users className="w-5 h-5" />}
          tone="sky"
        />
        <StatCard
          label="Skilled / Rajmistri"
          value={String(roleCounts['Rajmistri'] || 0)}
          sub={`Mates: ${roleCounts['Mate / Supervisor'] || 0}`}
          icon={<Users className="w-5 h-5" />}
          tone="emerald"
        />
        <StatCard
          label="Total Earned (All)"
          value={formatINR(masterStats.totalEarned)}
          sub="Across all projects"
          icon={<IndianRupee className="w-5 h-5" />}
          tone="slate"
        />
        <StatCard
          label="Pending Wages (Baaki)"
          value={formatINR(masterStats.totalPending)}
          sub="Overall due"
          icon={<Wallet className="w-5 h-5" />}
          tone={masterStats.totalPending > 0 ? 'amber' : 'emerald'}
        />
      </div>

      {/* Role Filter Pills + Search */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setRoleFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors ${
              roleFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            All Roles ({roleCounts.ALL})
          </button>
          {availableRoles.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors ${
                roleFilter === r
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {r} ({roleCounts[r] || 0})
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search worker by name, phone, ward or role..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:ring-2 focus:ring-orange-500 outline-none"
          />
        </div>
      </div>

      {/* Workers List / Table */}
      {ledgers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No workers found</p>
          <p className="text-xs text-slate-500 mt-1">
            Add workers to your Master Database so you can assign them to any Gram Sabha project.
          </p>
        </div>
      ) : (
        <>
          {viewMode === 'table' && (
            <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-orange-50/70 border-b border-orange-100 text-slate-700">
                  <th className="py-3 px-3 font-bold">#</th>
                  <th className="py-3 px-3 font-bold">Worker Name</th>
                  <th className="py-3 px-3 font-bold">Role</th>
                  <th className="py-3 px-3 font-bold">Phone / Location</th>
                  <th className="py-3 px-3 font-bold">Bank / UPI</th>
                  <th className="py-3 px-3 font-bold text-right">Wage/Day</th>
                  <th className="py-3 px-3 font-bold">Assigned Projects</th>
                  <th className="py-3 px-3 font-bold text-right">Days</th>
                  <th className="py-3 px-3 font-bold text-right">Earned</th>
                  <th className="py-3 px-3 font-bold text-right">Paid</th>
                  <th className="py-3 px-3 font-bold text-right">Baaki</th>
                  <th className="py-3 px-3 font-bold text-center">Status</th>
                  <th className="py-3 px-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgers.map(({ ledger: l, assignedProjects }, idx) => (
                  <tr key={l.worker.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3 text-slate-400 font-semibold">{idx + 1}</td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => setHistoryWorker(l.worker)}
                        className="font-bold text-slate-900 hover:text-orange-600 text-left"
                      >
                        {l.worker.name}
                      </button>
                      {!l.worker.active && (
                        <span className="ml-1.5 text-[10px] font-semibold text-slate-400">
                          (Inactive)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge tone="indigo">{l.worker.role}</Badge>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">
                      <div>{l.worker.phone || '—'}</div>
                      <div className="text-[11px] text-slate-400">{l.worker.villageOrWard || '—'}</div>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">
                      {l.worker.bankName || l.worker.bankAccountNumber ? (
                        <div>
                          <div className="font-semibold text-slate-700 truncate max-w-[150px]">
                            {l.worker.bankName || 'Bank'}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {l.worker.bankAccountNumber || '—'}
                            {l.worker.ifscCode ? ` • ${l.worker.ifscCode}` : ''}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">{l.worker.upiOrBank || '—'}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-800">
                      {formatINR(l.worker.defaultDailyWage)}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap gap-1 max-w-[200px]">
                        {assignedProjects.length === 0 ? (
                          <span className="text-[11px] text-slate-400 italic">None</span>
                        ) : (
                          assignedProjects.map(({ assignment, project }) => (
                            <span
                              key={assignment.id}
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-orange-50 text-orange-800 border border-orange-200"
                            >
                              {project?.code}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold">
                      {l.totalEquivalentDays}d
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold">
                      {formatINR(l.totalEarned)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-emerald-700 font-semibold">
                      {formatINR(l.totalPaid)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold ${
                        l.balanceDue > 0
                          ? 'text-rose-600'
                          : l.balanceDue < 0
                            ? 'text-sky-600'
                            : 'text-emerald-700'
                      }`}
                    >
                      {formatINR(Math.abs(l.balanceDue))}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <Badge tone={STATUS_LEDGER_BADGE[l.status]}>{l.status}</Badge>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openPayModal(l.worker, l.balanceDue)}
                          disabled={data.projects.length === 0}
                          className="px-2 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-[11px] font-semibold"
                          title="Pay wage or advance"
                        >
                          Pay
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(l.worker)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                          title="Edit worker"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteWorker(l.worker.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete worker"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
          )}
        <div
          className={
            viewMode === 'table'
              ? 'grid grid-cols-1 gap-3.5 md:hidden'
              : 'grid grid-cols-1 lg:grid-cols-2 gap-3.5'
          }
        >
          {ledgers.map(({ ledger: l, assignedProjects }) => (
            <div
              key={l.worker.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="font-bold text-slate-900 text-base">{l.worker.name}</h4>
                      <Badge tone="indigo">{l.worker.role}</Badge>
                      <Badge tone={STATUS_LEDGER_BADGE[l.status]}>{l.status}</Badge>
                      {!l.worker.active && <Badge tone="slate">Inactive</Badge>}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>
                        Default Wage:{' '}
                        <b className="text-slate-800">{formatINR(l.worker.defaultDailyWage)}/day</b>
                      </span>
                      {l.worker.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3" /> {l.worker.phone}
                        </span>
                      )}
                      {l.worker.villageOrWard && <span>{l.worker.villageOrWard}</span>}
                    </p>
                    {(l.worker.bankName || l.worker.bankAccountNumber || l.worker.upiOrBank) && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {l.worker.bankName ? `${l.worker.bankName} ` : ''}
                        {l.worker.bankAccountNumber ? `A/c: ${l.worker.bankAccountNumber}` : ''}
                        {l.worker.ifscCode ? ` (${l.worker.ifscCode})` : ''}
                        {!l.worker.bankAccountNumber && l.worker.upiOrBank ? l.worker.upiOrBank : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(l.worker)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      title="Edit worker"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteWorker(l.worker.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="Delete worker"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Assigned Projects */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400">Assigned to:</span>
                  {assignedProjects.length === 0 ? (
                    <span className="text-[11px] text-slate-400 italic">Not assigned yet</span>
                  ) : (
                    assignedProjects.map(({ assignment, project }) => (
                      <span
                        key={assignment.id}
                        className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-orange-50 text-orange-800 border border-orange-200"
                      >
                        {project?.code} ({assignment.role})
                      </span>
                    ))
                  )}
                </div>

                {/* Overall Hisaab */}
                <div className="grid grid-cols-4 gap-2 mt-3 bg-slate-50 rounded-xl p-2.5 text-center border border-slate-100">
                  <div>
                    <span className="text-[11px] text-slate-500 block">Days</span>
                    <span className="text-xs sm:text-sm font-bold text-slate-900">
                      {l.totalEquivalentDays}d
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Earned</span>
                    <span className="text-xs sm:text-sm font-bold text-slate-900">
                      {formatINR(l.totalEarned)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Paid</span>
                    <span className="text-xs sm:text-sm font-bold text-emerald-700">
                      {formatINR(l.totalPaid)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">
                      {l.balanceDue >= 0 ? 'Baaki' : 'Advance'}
                    </span>
                    <span
                      className={`text-xs sm:text-sm font-bold ${
                        l.balanceDue > 0
                          ? 'text-rose-600'
                          : l.balanceDue < 0
                            ? 'text-sky-600'
                            : 'text-emerald-700'
                      }`}
                    >
                      {formatINR(Math.abs(l.balanceDue))}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setHistoryWorker(l.worker)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline"
                >
                  View Full History
                </button>
                <button
                  type="button"
                  onClick={() => openPayModal(l.worker, l.balanceDue)}
                  disabled={data.projects.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  {l.balanceDue > 0 ? 'Pay Wage' : 'Give Advance'}
                </button>
              </div>
            </div>
          ))}
        </div>
        </>
      )}

      {/* Add / Edit Master Worker Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Master Worker' : 'Add Worker to Master Database'}
        subtitle="Set default role, daily wage, village/ward & bank details"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} noValidate className="space-y-4">
          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Worker Full Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., Mahesh Kumar"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Primary Role *</label>
                <button
                  type="button"
                  onClick={() =>
                    setListEditor({ kind: 'list', key: 'workerRoles', title: 'Worker Roles' })
                  }
                  className="text-[11px] font-semibold text-slate-500 hover:text-orange-600"
                >
                  Edit
                </button>
              </div>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as WorkerRole })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {availableRoles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Daily Wage (₹/day) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={form.defaultDailyWage || ''}
                onChange={(e) => {
                  const clean = sanitizeIntegerInput(e.target.value);
                  setForm({ ...form, defaultDailyWage: clean === '' ? 0 : Number(clean) });
                }}
                placeholder="e.g. 450"
                className="w-full px-3 py-2 rounded-xl border border-orange-400 text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone Number (10 digits)
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={form.phone}
                onChange={(e) => {
                  setForm({ ...form, phone: sanitizePhoneInput(e.target.value) });
                  setFormError('');
                }}
                placeholder="10-digit mobile"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Village</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setListEditor({ kind: 'list', key: 'villages', title: 'Villages' })
                    }
                    className="text-[11px] font-semibold text-slate-500 hover:text-orange-600"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingCustomVillage((v) => !v)}
                    className="text-[11px] font-bold text-orange-600 hover:underline"
                  >
                    {addingCustomVillage ? 'Choose List' : '+ Custom'}
                  </button>
                </div>
              </div>
              {addingCustomVillage ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={customVillageInput}
                    onChange={(e) => setCustomVillageInput(e.target.value)}
                    placeholder="New Village..."
                    className="w-full px-2.5 py-2 rounded-xl border border-orange-400 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomVillage}
                    className="px-2.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={form.village ?? ''}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_CUSTOM_VILLAGE__') {
                      setAddingCustomVillage(true);
                    } else {
                      handleWorkerVillageChange(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Select Village</option>
                  {availableVillages.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                  <option value="__ADD_CUSTOM_VILLAGE__">+ Add Custom Village...</option>
                </select>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Ward No.</label>
                {form.village && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setListEditor({ kind: 'wards', village: form.village! })}
                      className="text-[11px] font-semibold text-slate-500 hover:text-orange-600"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingCustomWard((v) => !v)}
                      className="text-[11px] font-bold text-orange-600 hover:underline"
                    >
                      {addingCustomWard ? 'Choose List' : '+ Custom'}
                    </button>
                  </div>
                )}
              </div>
              {addingCustomWard ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={customWardInput}
                    onChange={(e) => setCustomWardInput(e.target.value)}
                    placeholder="e.g. Ward 08..."
                    className="w-full px-2.5 py-2 rounded-xl border border-orange-400 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomWard}
                    className="px-2.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={form.ward ?? ''}
                  disabled={!form.village && availableWardsForVillage.length === 0}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_CUSTOM_WARD__') {
                      setAddingCustomWard(true);
                    } else {
                      setForm({ ...form, ward: e.target.value });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">
                    {form.village ? 'Select Ward No.' : 'Select Village First'}
                  </option>
                  {availableWardsForVillage.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                  {form.village && <option value="__ADD_CUSTOM_WARD__">+ Add Custom Ward...</option>}
                </select>
              )}
            </div>
          </div>

          {/* Bank Details Section */}
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Bank & Payment Details (Optional)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Bank Name</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setListEditor({ kind: 'list', key: 'banks', title: 'Bank Names' })
                      }
                      className="text-[11px] font-semibold text-slate-500 hover:text-orange-600"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingCustomBank((v) => !v)}
                      className="text-[11px] font-bold text-orange-600 hover:underline"
                    >
                      {addingCustomBank ? 'Choose List' : '+ Custom'}
                    </button>
                  </div>
                </div>
                {addingCustomBank ? (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={customBankInput}
                      onChange={(e) => setCustomBankInput(e.target.value)}
                      placeholder="Enter Bank Name..."
                      className="w-full px-2.5 py-2 rounded-xl border border-orange-400 text-xs bg-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveCustomBank}
                      className="px-2.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <select
                    value={form.bankName ?? ''}
                    onChange={(e) => {
                      if (e.target.value === '__ADD_CUSTOM_BANK__') {
                        setAddingCustomBank(true);
                      } else {
                        setForm({ ...form, bankName: e.target.value });
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="">Select Bank</option>
                    {availableBanks.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                    <option value="__ADD_CUSTOM_BANK__">+ Add Custom Bank...</option>
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  UPI ID / Note
                </label>
                <input
                  type="text"
                  value={form.upiOrBank}
                  onChange={(e) => setForm({ ...form, upiOrBank: e.target.value })}
                  placeholder="Optional (e.g. name@upi)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Account Number
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={18}
                  value={form.bankAccountNumber ?? ''}
                  onChange={(e) => {
                    setForm({ ...form, bankAccountNumber: sanitizeAccountNumber(e.target.value) });
                    setFormError('');
                  }}
                  placeholder="9-18 digit A/c No."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  IFSC Code
                </label>
                <input
                  type="text"
                  maxLength={11}
                  value={form.ifscCode ?? ''}
                  onChange={(e) => {
                    setForm({ ...form, ifscCode: sanitizeIFSC(e.target.value) });
                    setFormError('');
                  }}
                  placeholder="e.g. SBIN0001234"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white font-mono uppercase"
                />
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
              className="rounded accent-orange-600"
            />
            Active Worker (Available for new project assignments)
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white"
            >
              {editingId ? 'Save Worker' : 'Add to Master'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Pay Worker Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={payTarget ? `Pay Wage — ${payTarget.worker.name}` : ''}
        subtitle="Record payout under a project"
      >
        {payTarget && (
          <form onSubmit={handlePaySubmit} className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 flex justify-between text-sm">
              <span className="text-slate-600">Overall Balance Due:</span>
              <span className="font-bold text-rose-600">
                {formatINR(Math.max(0, payTarget.balanceDue))}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Project *</label>
                <select
                  value={payTarget.projectId}
                  onChange={(e) => setPayTarget({ ...payTarget, projectId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹) *</label>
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
                  className="w-full px-3 py-2 rounded-xl border border-orange-400 text-base font-bold"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
                <select
                  value={payType}
                  onChange={(e) =>
                    setPayType(e.target.value as 'Wage Payout' | 'Advance' | 'Final Settlement')
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="Wage Payout">Wage Payout</option>
                  <option value="Advance">Advance</option>
                  <option value="Final Settlement">Final Settlement</option>
                </select>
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
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="Voucher / UPI Ref (optional)"
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Notes (optional)"
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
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
                Record Payout
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Worker History Modal */}
      <Modal
        open={Boolean(historyWorker)}
        onClose={() => setHistoryWorker(null)}
        title={historyWorker ? `Worker History — ${historyWorker.name}` : ''}
        subtitle="Attendance & wage payouts across all projects"
        maxWidth="max-w-2xl"
      >
        {historyWorker && (() => {
          const histLedger = computeWorkerLedger(
            historyWorker,
            'ALL',
            data.attendance,
            data.workerPayments
          );
          const histAttendance = data.attendance
            .filter((a) => a.workerId === historyWorker.id)
            .sort((a, b) => b.date.localeCompare(a.date));
          const histPayments = data.workerPayments
            .filter((p) => p.workerId === historyWorker.id)
            .sort((a, b) => b.date.localeCompare(a.date));

          return (
            <div className="space-y-4">
              {/* Top Total Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-orange-50/70 border border-orange-200 rounded-xl p-3 text-center">
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 block">Total Days</span>
                  <span className="text-sm font-extrabold text-slate-900">
                    {histLedger.totalEquivalentDays}d ({histAttendance.length})
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 block">Total Earned</span>
                  <span className="text-sm font-extrabold text-slate-900">
                    {formatINR(histLedger.totalEarned)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 block">Total Paid</span>
                  <span className="text-sm font-extrabold text-emerald-700">
                    {formatINR(histLedger.totalPaid)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-slate-500 block">
                    {histLedger.balanceDue < 0 ? 'Advance' : 'Balance Due'}
                  </span>
                  <span
                    className={`text-sm font-extrabold ${
                      histLedger.balanceDue > 0
                        ? 'text-rose-600'
                        : histLedger.balanceDue < 0
                          ? 'text-sky-600'
                          : 'text-emerald-700'
                    }`}
                  >
                    {formatINR(Math.abs(histLedger.balanceDue))}
                  </span>
                </div>
              </div>

              {/* Attendance Log Table with Total at Top */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Attendance Log ({histAttendance.length})
                  </h4>
                  <span className="text-xs font-bold text-slate-900">
                    Total Earned: {formatINR(histLedger.totalEarned)}
                  </span>
                </div>
                <div className="border border-slate-200 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100 text-slate-700 sticky top-0">
                      <tr>
                        <th className="py-2 px-3 font-bold">Date</th>
                        <th className="py-2 px-3 font-bold">Project</th>
                        <th className="py-2 px-3 font-bold">Status</th>
                        <th className="py-2 px-3 font-bold text-right">Wage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr className="bg-orange-50/60 font-bold text-slate-900">
                        <td className="py-2 px-3" colSpan={3}>
                          Total ({histLedger.totalEquivalentDays} equiv. days)
                        </td>
                        <td className="py-2 px-3 text-right">
                          {formatINR(histLedger.totalEarned)}
                        </td>
                      </tr>
                      {histAttendance.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-3 px-3 text-center text-slate-400">
                            No attendance records yet.
                          </td>
                        </tr>
                      ) : (
                        histAttendance.map((a) => (
                          <tr key={a.id} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-semibold text-slate-800 whitespace-nowrap">
                              {formatDateIN(a.date)}
                            </td>
                            <td className="py-2 px-3 font-semibold text-emerald-700">
                              {projectMap.get(a.projectId)?.code ?? a.projectId}
                            </td>
                            <td className="py-2 px-3 font-semibold text-indigo-700">
                              {a.status}
                              {a.nmmsStatus && (
                                <span className="ml-1.5 text-[10px] text-slate-600">
                                  • NMMS: {a.nmmsStatus}
                                  {a.nmmsStatus === 'Marked' && a.nmmsMarkedDate
                                    ? ` (${formatDateIN(a.nmmsMarkedDate)})`
                                    : ''}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-slate-900">
                              {formatINR(a.computedWage)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Wage Payouts Table with Total at Top */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Wage Payouts ({histPayments.length})
                  </h4>
                  <span className="text-xs font-bold text-emerald-700">
                    Total Paid: {formatINR(histLedger.totalPaid)}
                  </span>
                </div>
                <div className="border border-slate-200 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100 text-slate-700 sticky top-0">
                      <tr>
                        <th className="py-2 px-3 font-bold">Date</th>
                        <th className="py-2 px-3 font-bold">Project &amp; Mode</th>
                        <th className="py-2 px-3 font-bold text-right">Paid</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr className="bg-emerald-50/70 font-bold text-emerald-800">
                        <td className="py-2 px-3" colSpan={2}>
                          Total Payouts ({histPayments.length})
                        </td>
                        <td className="py-2 px-3 text-right">
                          {formatINR(histLedger.totalPaid)}
                        </td>
                      </tr>
                      {histPayments.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-3 px-3 text-center text-slate-400">
                            No wage payouts recorded yet.
                          </td>
                        </tr>
                      ) : (
                        histPayments.map((p) => (
                          <tr key={p.id} className="hover:bg-emerald-50/30">
                            <td className="py-2 px-3 font-semibold text-slate-800 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                {formatDateIN(p.date)}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-slate-600">
                              {projectMap.get(p.projectId)?.code ?? ''} • {p.paymentType} ({p.mode})
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-emerald-700">
                              {formatINR(p.amount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>
      <DropdownEditorModal
        open={Boolean(listEditor)}
        onClose={() => setListEditor(null)}
        title={
          listEditor?.kind === 'list'
            ? `Edit ${listEditor.title}`
            : listEditor?.kind === 'wards'
              ? `Edit Wards — ${listEditor.village}`
              : 'Edit Dropdown'
        }
        items={
          listEditor?.kind === 'list'
            ? getDropdownOptions(data, listEditor.key)
            : listEditor?.kind === 'wards'
              ? getVillageWardOptions(data, listEditor.village)
              : []
        }
        onSaveItems={(nextItems, renames) => {
          if (!listEditor) return;
          if (listEditor.kind === 'list') {
            onSaveManagedList(listEditor.key, nextItems, renames);
            const renameMap = new Map(renames.map((r) => [r.from, r.to]));
            setForm((prev) => ({
              ...prev,
              role:
                listEditor.key === 'workerRoles'
                  ? renameMap.get(prev.role) ?? prev.role
                  : prev.role,
              village:
                listEditor.key === 'villages'
                  ? renameMap.get(prev.village ?? '') ?? prev.village
                  : prev.village,
              bankName:
                listEditor.key === 'banks'
                  ? renameMap.get(prev.bankName ?? '') ?? prev.bankName
                  : prev.bankName,
            }));
          } else {
            onSaveVillageWardsList(listEditor.village, nextItems, renames);
            const renameMap = new Map(renames.map((r) => [r.from, r.to]));
            setForm((prev) => ({
              ...prev,
              ward: renameMap.get(prev.ward ?? '') ?? prev.ward,
            }));
          }
        }}
      />
        </>
      )}
    </div>
  );
};
