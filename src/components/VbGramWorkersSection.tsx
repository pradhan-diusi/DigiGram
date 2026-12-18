import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Filter,
  IdCard,
  LayoutGrid,
  Search,
  Table2,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  DigiGramData,
  EkycStatus,
  ManagedListKey,
  VbGramWorkerType,
  Worker,
} from '../types';
import { getTodayISO } from '../utils/format';
import { getDropdownOptions, getVillageWardOptions } from '../utils/lists';
import { isVbGramWorker } from '../utils/workers';
import { Badge, Modal, StatCard } from './ui/Primitives';

interface VbGramWorkersSectionProps {
  data: DigiGramData;
  onAddWorker: (w: Omit<Worker, 'id'>) => Worker;
  onUpdateWorker: (id: string, patch: Partial<Worker>) => void;
  onDeleteWorker: (id: string) => void;
  onAddCustomVillage: (name: string) => void;
  onAddCustomVillageWard: (village: string, ward: string) => void;
  onOpenHistory: (worker: Worker) => void;
  onOpenListEditor: (
    editor: { kind: 'list'; key: ManagedListKey; title: string } | { kind: 'wards'; village: string }
  ) => void;
}

interface VbWorkerForm {
  village: string;
  ward: string;
  jobCardNumber: string;
  name: string;
  vbWorkerType: VbGramWorkerType;
  ekycStatus: EkycStatus;
  headOfFamily: boolean;
  active: boolean;
}

export const VbGramWorkersSection: React.FC<VbGramWorkersSectionProps> = ({
  data,
  onAddWorker,
  onUpdateWorker,
  onDeleteWorker,
  onAddCustomVillage,
  onAddCustomVillageWard,
  onOpenHistory,
  onOpenListEditor,
}) => {
  const vbWorkers = useMemo(() => data.workers.filter(isVbGramWorker), [data.workers]);
  const availableVillages = useMemo(() => getDropdownOptions(data, 'villages'), [data]);

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [villageFilter, setVillageFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<VbGramWorkerType | 'ALL'>('ALL');
  const [ekycFilter, setEkycFilter] = useState<EkycStatus | 'ALL'>('ALL');
  const [hofFilter, setHofFilter] = useState<'ALL' | 'YES' | 'NO'>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [addingCustomVillage, setAddingCustomVillage] = useState(false);
  const [customVillageInput, setCustomVillageInput] = useState('');
  const [addingCustomWard, setAddingCustomWard] = useState(false);
  const [customWardInput, setCustomWardInput] = useState('');

  const [form, setForm] = useState<VbWorkerForm>({
    village: availableVillages[0] ?? '',
    ward: '',
    jobCardNumber: '',
    name: '',
    vbWorkerType: 'Unskilled',
    ekycStatus: 'Pending',
    headOfFamily: false,
    active: true,
  });

  const availableWardsForVillage = useMemo(() => {
    const v = form.village.trim();
    if (!v) return [];
    const list = getVillageWardOptions(data, v);
    const cur = form.ward.trim();
    if (cur && !list.some((w) => w.toLowerCase() === cur.toLowerCase())) {
      return [...list, cur];
    }
    return list;
  }, [data, form.village, form.ward]);

  const filteredWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vbWorkers.filter((w) => {
      if (villageFilter !== 'ALL' && (w.village ?? '') !== villageFilter) return false;
      const wType: VbGramWorkerType = w.vbWorkerType === 'Skilled' ? 'Skilled' : 'Unskilled';
      if (typeFilter !== 'ALL' && wType !== typeFilter) return false;
      const wEkyc: EkycStatus = w.ekycStatus === 'eKYC Done' ? 'eKYC Done' : 'Pending';
      if (ekycFilter !== 'ALL' && wEkyc !== ekycFilter) return false;
      const isHof = Boolean(w.headOfFamily);
      if (hofFilter === 'YES' && !isHof) return false;
      if (hofFilter === 'NO' && isHof) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        (w.jobCardNumber ?? '').toLowerCase().includes(q) ||
        (w.village ?? '').toLowerCase().includes(q) ||
        (w.ward ?? '').toLowerCase().includes(q)
      );
    });
  }, [vbWorkers, search, villageFilter, typeFilter, ekycFilter, hofFilter]);

  const stats = useMemo(() => {
    let skilled = 0;
    let unskilled = 0;
    let ekycDone = 0;
    let hofYes = 0;
    for (const w of filteredWorkers) {
      if (w.vbWorkerType === 'Skilled') skilled += 1;
      else unskilled += 1;
      if (w.ekycStatus === 'eKYC Done') ekycDone += 1;
      if (w.headOfFamily) hofYes += 1;
    }
    return {
      total: filteredWorkers.length,
      skilled,
      unskilled,
      ekycDone,
      ekycPending: filteredWorkers.length - ekycDone,
      hofYes,
    };
  }, [filteredWorkers]);

  const openNew = () => {
    const defV = availableVillages[0] ?? 'Diusi';
    const defWards = getVillageWardOptions(data, defV);
    setEditingId(null);
    setFormError('');
    setAddingCustomVillage(false);
    setCustomVillageInput('');
    setAddingCustomWard(false);
    setCustomWardInput('');
    setForm({
      village: defV,
      ward: defWards.length === 1 ? defWards[0] : '',
      jobCardNumber: '',
      name: '',
      vbWorkerType: 'Unskilled',
      ekycStatus: 'Pending',
      headOfFamily: false,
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
    setForm({
      village: w.village ?? '',
      ward: w.ward ?? '',
      jobCardNumber: w.jobCardNumber ?? '',
      name: w.name,
      vbWorkerType: w.vbWorkerType === 'Skilled' ? 'Skilled' : 'Unskilled',
      ekycStatus: w.ekycStatus === 'eKYC Done' ? 'eKYC Done' : 'Pending',
      headOfFamily: Boolean(w.headOfFamily),
      active: w.active !== false,
    });
    setModalOpen(true);
  };

  const handleVillageChange = (village: string) => {
    const wards = getVillageWardOptions(data, village);
    const nextWard =
      wards.length === 1 ? wards[0] : wards.includes(form.ward) ? form.ward : '';
    setForm((prev) => ({ ...prev, village, ward: nextWard }));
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
    const cleanV = form.village.trim();
    if (!cleanW) return;
    if (cleanV) {
      onAddCustomVillageWard(cleanV, cleanW);
    }
    setForm((prev) => ({ ...prev, ward: cleanW }));
    setCustomWardInput('');
    setAddingCustomWard(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    const cleanJobCard = form.jobCardNumber.trim();

    let finalVillage = form.village.trim();
    if (addingCustomVillage && customVillageInput.trim()) {
      finalVillage = customVillageInput.trim();
      onAddCustomVillage(finalVillage);
    }
    let finalWard = form.ward.trim();
    if (addingCustomWard && customWardInput.trim()) {
      finalWard = customWardInput.trim();
      if (finalVillage) onAddCustomVillageWard(finalVillage, finalWard);
    }

    if (!finalVillage) {
      setFormError('Village selection zaroori hai.');
      return;
    }
    if (!cleanJobCard) {
      setFormError('Job Card Number zaroori hai.');
      return;
    }
    if (!cleanName) {
      setFormError('Worker Naam zaroori hai.');
      return;
    }

    const dup = vbWorkers.find(
      (w) =>
        w.id !== editingId &&
        (w.jobCardNumber ?? '').trim().toLowerCase() === cleanJobCard.toLowerCase() &&
        w.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (dup) {
      setFormError(
        `Worker "${cleanName}" (Job Card: ${cleanJobCard}) VB-GRAM-G list mein pehle se maujood hai.`
      );
      return;
    }

    const combinedLocation =
      finalVillage && finalWard
        ? `${finalVillage} (${finalWard})`
        : finalVillage || finalWard || '';

    const existing = editingId ? vbWorkers.find((w) => w.id === editingId) : undefined;
    const payload: Omit<Worker, 'id'> = {
      workerCategory: 'vb-gram-g',
      name: cleanName,
      phone: existing?.phone ?? '',
      role: form.vbWorkerType,
      defaultDailyWage: existing?.defaultDailyWage ?? 0,
      village: finalVillage,
      ward: finalWard,
      villageOrWard: combinedLocation,
      upiOrBank: existing?.upiOrBank ?? '',
      bankName: existing?.bankName,
      bankAccountNumber: existing?.bankAccountNumber,
      ifscCode: existing?.ifscCode,
      jobCardNumber: cleanJobCard,
      vbWorkerType: form.vbWorkerType,
      ekycStatus: form.ekycStatus,
      headOfFamily: form.headOfFamily,
      assignedProjectIds: existing?.assignedProjectIds ?? [],
      active: form.active,
    };

    if (editingId) {
      onUpdateWorker(editingId, payload);
    } else {
      onAddWorker(payload);
    }
    setModalOpen(false);
  };

  const exportExcel = () => {
    if (filteredWorkers.length === 0) return;
    const rows = filteredWorkers.map((w, idx) => ({
      SN: idx + 1,
      Village: w.village ?? '',
      'Ward No.': w.ward ?? '',
      'Job Card Number': w.jobCardNumber ?? '',
      'Worker Name': w.name,
      'Worker Type': w.vbWorkerType ?? 'Unskilled',
      'eKYC Status': w.ekycStatus ?? 'Pending',
      'Head of the Family': w.headOfFamily ? 'Yes' : 'No',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'VB_GRAM_G_Workers');
    XLSX.writeFile(wb, `DigiGram_VB_GRAM_G_Workers_${getTodayISO()}.xlsx`);
  };

  const hasActiveFilters =
    villageFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    ekycFilter !== 'ALL' ||
    hofFilter !== 'ALL' ||
    search.trim() !== '';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            VB-GRAM-G Worker Database ({vbWorkers.length})
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Dedicated Job Card worker registry for VB-GRAM-G Work Plan projects only
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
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
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className={`sm:hidden inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-bold ${
              mobileFiltersOpen || hasActiveFilters
                ? 'bg-orange-50 text-orange-700 border-orange-300'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            <Filter className="w-4 h-4" /> Filter
          </button>

          {filteredWorkers.length > 0 && (
            <button
              type="button"
              onClick={exportExcel}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-xs"
            >
              <Download className="w-4 h-4" /> Export Excel
            </button>
          )}

          <button
            type="button"
            onClick={openNew}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-xs sm:text-sm shadow-xs"
          >
            <UserPlus className="w-4 h-4" />
            Add VB-GRAM-G Worker
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Total Job Card Workers"
          value={String(stats.total)}
          sub={`Skilled: ${stats.skilled} • Unskilled: ${stats.unskilled}`}
          icon={<Users className="w-5 h-5" />}
          tone="orange"
        />
        <StatCard
          label="eKYC Done"
          value={String(stats.ekycDone)}
          sub={
            stats.total > 0
              ? `${((stats.ekycDone / stats.total) * 100).toFixed(0)}% verified`
              : 'No workers yet'
          }
          icon={<CheckCircle2 className="w-5 h-5" />}
          tone="emerald"
        />
        <StatCard
          label="eKYC Pending"
          value={String(stats.ekycPending)}
          sub="Verification pending"
          icon={<Clock className="w-5 h-5" />}
          tone={stats.ekycPending > 0 ? 'amber' : 'emerald'}
        />
        <StatCard
          label="Head of Family (Yes)"
          value={String(stats.hofYes)}
          sub="Registered HOF cards"
          icon={<UserCheck className="w-5 h-5" />}
          tone="indigo"
        />
      </div>

      {/* Search & Filters */}
      <div
        className={`bg-white rounded-2xl border border-slate-200 p-3 shadow-xs grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 ${
          mobileFiltersOpen ? 'grid' : 'hidden sm:grid'
        }`}
      >
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Worker Naam, Job Card No., Village..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:ring-2 focus:ring-orange-500 outline-none"
          />
        </div>

        <select
          value={villageFilter}
          onChange={(e) => {
            setVillageFilter(e.target.value);
            setMobileFiltersOpen(false);
          }}
          className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
        >
          <option value="ALL">All Villages</option>
          {availableVillages.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as VbGramWorkerType | 'ALL');
            setMobileFiltersOpen(false);
          }}
          className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
        >
          <option value="ALL">All Worker Types</option>
          <option value="Skilled">Skilled</option>
          <option value="Unskilled">Unskilled</option>
        </select>

        <select
          value={ekycFilter}
          onChange={(e) => {
            setEkycFilter(e.target.value as EkycStatus | 'ALL');
            setMobileFiltersOpen(false);
          }}
          className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
        >
          <option value="ALL">All eKYC Status</option>
          <option value="eKYC Done">eKYC Done</option>
          <option value="Pending">Pending</option>
        </select>

        <div className="flex gap-1.5">
          <select
            value={hofFilter}
            onChange={(e) => {
              setHofFilter(e.target.value as 'ALL' | 'YES' | 'NO');
              setMobileFiltersOpen(false);
            }}
            className="flex-1 px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
          >
            <option value="ALL">HOF: All</option>
            <option value="YES">HOF: Yes</option>
            <option value="NO">HOF: No</option>
          </select>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setVillageFilter('ALL');
                setTypeFilter('ALL');
                setEkycFilter('ALL');
                setHofFilter('ALL');
                setSearch('');
                setMobileFiltersOpen(false);
              }}
              className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* List / Table */}
      {filteredWorkers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
          <IdCard className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            No VB-GRAM-G workers registered yet
          </p>
          <p className="text-xs text-slate-500">
            Click &quot;Add VB-GRAM-G Worker&quot; to register Job Card workers for VB-GRAM-G projects.
          </p>
        </div>
      ) : (
        <>
          {viewMode === 'table' && (
            <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-orange-50/70 border-b border-orange-100 text-slate-700 whitespace-nowrap">
                      <th className="py-3 px-3 font-bold">SN</th>
                      <th className="py-3 px-3 font-bold">Village</th>
                      <th className="py-3 px-3 font-bold">Ward No.</th>
                      <th className="py-3 px-3 font-bold">Job Card Number</th>
                      <th className="py-3 px-3 font-bold">Worker Naam</th>
                      <th className="py-3 px-3 font-bold">Worker Type</th>
                      <th className="py-3 px-3 font-bold">eKYC Status</th>
                      <th className="py-3 px-3 font-bold text-center">Head of the Family</th>
                      <th className="py-3 px-3 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredWorkers.map((w, idx) => {
                      const wType: VbGramWorkerType =
                        w.vbWorkerType === 'Skilled' ? 'Skilled' : 'Unskilled';
                      const wEkyc: EkycStatus =
                        w.ekycStatus === 'eKYC Done' ? 'eKYC Done' : 'Pending';
                      return (
                        <tr key={w.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3 text-slate-400 font-semibold">{idx + 1}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                            {w.village || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                            {w.ward || '—'}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-mono text-[11px] font-bold bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-200">
                              {w.jobCardNumber || '—'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => onOpenHistory(w)}
                              className="font-bold text-slate-900 hover:text-orange-600 text-left"
                            >
                              {w.name}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <Badge tone={wType === 'Skilled' ? 'indigo' : 'sky'}>{wType}</Badge>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <Badge tone={wEkyc === 'eKYC Done' ? 'emerald' : 'amber'}>
                              {wEkyc}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <Badge tone={w.headOfFamily ? 'emerald' : 'slate'}>
                              {w.headOfFamily ? 'Yes' : 'No'}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onOpenHistory(w)}
                                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold"
                              >
                                History
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(w)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-orange-700 hover:bg-orange-50"
                                title="Edit worker"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteWorker(w.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                title="Delete worker (PIN)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Mobile & Cards View */}
          <div
            className={
              viewMode === 'table'
                ? 'grid grid-cols-1 gap-3 md:hidden'
                : 'grid grid-cols-1 md:grid-cols-2 gap-3.5'
            }
          >
            {filteredWorkers.map((w) => {
              const wType: VbGramWorkerType =
                w.vbWorkerType === 'Skilled' ? 'Skilled' : 'Unskilled';
              const wEkyc: EkycStatus =
                w.ekycStatus === 'eKYC Done' ? 'eKYC Done' : 'Pending';
              return (
                <div
                  key={w.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-200">
                          {w.jobCardNumber || 'No Job Card'}
                        </span>
                        <Badge tone={wType === 'Skilled' ? 'indigo' : 'sky'}>{wType}</Badge>
                        <Badge tone={wEkyc === 'eKYC Done' ? 'emerald' : 'amber'}>{wEkyc}</Badge>
                      </div>
                      <h4 className="font-bold text-slate-900 text-base mt-1.5">{w.name}</h4>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(w)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-orange-700 hover:bg-orange-50"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWorker(w.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-xl p-2.5 text-xs border border-slate-100">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Village
                      </span>
                      <span className="font-semibold text-slate-800">{w.village || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Ward No.
                      </span>
                      <span className="font-semibold text-slate-800">{w.ward || '—'}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Head of Family
                      </span>
                      <Badge tone={w.headOfFamily ? 'emerald' : 'slate'}>
                        {w.headOfFamily ? 'Yes' : 'No'}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={() => onOpenHistory(w)}
                      className="text-xs font-semibold text-orange-700 hover:underline"
                    >
                      View Attendance &amp; Wage History →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Add / Edit VB-GRAM-G Worker Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit VB-GRAM-G Worker' : 'Add VB-GRAM-G Job Card Worker'}
        subtitle="Village, Ward, Job Card Number, Worker Naam, Type, eKYC & Head of Family"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {formError}
            </div>
          )}

          {/* Village & Ward No. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Village *</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenListEditor({ kind: 'list', key: 'villages', title: 'Villages' })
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
                    className="px-2.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold shrink-0"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={form.village}
                  onChange={(e) => handleVillageChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
                >
                  <option value="">Select Village</option>
                  {availableVillages.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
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
                      onClick={() =>
                        onOpenListEditor({ kind: 'wards', village: form.village })
                      }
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
                    placeholder="e.g., Ward 08"
                    className="w-full px-2.5 py-2 rounded-xl border border-orange-400 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomWard}
                    className="px-2.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold shrink-0"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={form.ward}
                  disabled={!form.village && availableWardsForVillage.length === 0}
                  onChange={(e) => setForm({ ...form, ward: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white disabled:bg-slate-100"
                >
                  <option value="">
                    {form.village ? 'Select Ward No.' : 'Select Village First'}
                  </option>
                  {availableWardsForVillage.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Job Card Number & Worker Naam */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Job Card Number *
              </label>
              <input
                type="text"
                required
                value={form.jobCardNumber}
                onChange={(e) => setForm({ ...form, jobCardNumber: e.target.value })}
                placeholder="e.g., UK-05-012-001/045"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Worker Naam (Worker Name) *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Enter Worker Full Name"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* Worker Type, eKYC Status, Head of the Family */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Worker Type *
              </label>
              <select
                value={form.vbWorkerType}
                onChange={(e) =>
                  setForm({ ...form, vbWorkerType: e.target.value as VbGramWorkerType })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
              >
                <option value="Skilled">Skilled</option>
                <option value="Unskilled">Unskilled</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                eKYC Status *
              </label>
              <select
                value={form.ekycStatus}
                onChange={(e) => setForm({ ...form, ekycStatus: e.target.value as EkycStatus })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
              >
                <option value="eKYC Done">eKYC Done</option>
                <option value="Pending">Pending</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Head of the Family *
              </label>
              <select
                value={form.headOfFamily ? 'Yes' : 'No'}
                onChange={(e) => setForm({ ...form, headOfFamily: e.target.value === 'Yes' })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
              >
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-sm font-bold bg-orange-600 hover:bg-orange-700 text-white"
            >
              {editingId ? 'Update Worker' : 'Save VB-GRAM-G Worker'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
