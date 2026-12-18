import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  Filter,
  IdCard,
  IndianRupee,
  LayoutGrid,
  Search,
  Table2,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  DigiGramData,
  EkycStatus,
  ManagedListKey,
  VbGramWageRates,
  VbGramWorkerType,
  Worker,
  WorkerCaste,
  WorkerGender,
} from '../types';
import { formatINR, getTodayISO } from '../utils/format';
import { getDropdownOptions, getVillageWardOptions } from '../utils/lists';
import {
  getVbGramWageRates,
  getVbGramWorkerWage,
  isEkycDone,
  isVbGramWorker,
} from '../utils/workers';
import {
  downloadVbWorkerTemplate,
  parseVbWorkerFile,
  type ParsedVbWorkerRow,
  VB_CASTES,
  VB_GENDERS,
} from '../utils/vbWorkerImport';
import { VbWageRatesModal } from './VbWageRatesModal';
import { Badge, Modal, StatCard } from './ui/Primitives';

interface VbGramWorkersSectionProps {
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
  active: boolean;
}

export const VbGramWorkersSection: React.FC<VbGramWorkersSectionProps> = ({
  data,
  onAddWorker,
  onImportVbWorkersBulk,
  onUpdateVbGramWageRates,
  onUpdateWorker,
  onDeleteWorker,
  onAddCustomVillage,
  onAddCustomVillageWard,
  onOpenHistory,
  onOpenListEditor,
}) => {
  const vbWorkers = useMemo(() => data.workers.filter(isVbGramWorker), [data.workers]);
  const availableVillages = useMemo(() => getDropdownOptions(data, 'villages'), [data]);
  const vbRates = useMemo(() => getVbGramWageRates(data), [data]);
  const [wageModalOpen, setWageModalOpen] = useState(false);

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [villageFilter, setVillageFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<VbGramWorkerType | 'ALL'>('ALL');
  const [ekycFilter, setEkycFilter] = useState<'ALL' | 'Done' | 'Pending'>('ALL');
  const [casteFilter, setCasteFilter] = useState<WorkerCaste | 'ALL'>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [addingCustomVillage, setAddingCustomVillage] = useState(false);
  const [customVillageInput, setCustomVillageInput] = useState('');
  const [addingCustomWard, setAddingCustomWard] = useState(false);
  const [customWardInput, setCustomWardInput] = useState('');

  // Bulk Upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkParsing, setBulkParsing] = useState(false);
  const [bulkFileName, setBulkFileName] = useState('');
  const [bulkRows, setBulkRows] = useState<ParsedVbWorkerRow[]>([]);
  const [bulkSelected, setBulkSelected] = useState<Record<number, boolean>>({});
  const [bulkMode, setBulkMode] = useState<'upsert' | 'skipDuplicates'>('upsert');
  const [bulkError, setBulkError] = useState('');
  const [importNotice, setImportNotice] = useState('');

  const [form, setForm] = useState<VbWorkerForm>({
    village: availableVillages[0] ?? '',
    ward: '',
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
      const done = isEkycDone(w.ekycStatus);
      if (ekycFilter === 'Done' && !done) return false;
      if (ekycFilter === 'Pending' && done) return false;
      if (casteFilter !== 'ALL' && (w.caste ?? 'General') !== casteFilter) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        (w.jobCardNumber ?? '').toLowerCase().includes(q) ||
        (w.headOfHouseholdName ?? '').toLowerCase().includes(q) ||
        (w.fatherHusbandName ?? '').toLowerCase().includes(q) ||
        (w.village ?? '').toLowerCase().includes(q) ||
        (w.ward ?? '').toLowerCase().includes(q) ||
        (w.ekycDoneBy ?? '').toLowerCase().includes(q)
      );
    });
  }, [vbWorkers, search, villageFilter, typeFilter, ekycFilter, casteFilter]);

  const stats = useMemo(() => {
    let skilled = 0;
    let unskilled = 0;
    let ekycDone = 0;
    let disabledCount = 0;
    const jobCards = new Set<string>();
    for (const w of filteredWorkers) {
      if (w.vbWorkerType === 'Skilled') skilled += 1;
      else unskilled += 1;
      if (isEkycDone(w.ekycStatus)) ekycDone += 1;
      if (w.disabled) disabledCount += 1;
      if (w.jobCardNumber?.trim()) jobCards.add(w.jobCardNumber.trim().toLowerCase());
    }
    return {
      total: filteredWorkers.length,
      skilled,
      unskilled,
      ekycDone,
      ekycPending: filteredWorkers.length - ekycDone,
      disabledCount,
      uniqueJobCards: jobCards.size,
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
      headOfHouseholdName: w.headOfHouseholdName ?? (w.headOfFamily ? w.name : ''),
      caste: w.caste ?? 'General',
      name: w.name,
      fatherHusbandName: w.fatherHusbandName ?? '',
      gender: w.gender ?? 'Male',
      jobCardNumber: w.jobCardNumber ?? '',
      disabled: Boolean(w.disabled),
      vbWorkerType: w.vbWorkerType === 'Skilled' ? 'Skilled' : 'Unskilled',
      ekycStatus: isEkycDone(w.ekycStatus) ? 'Done' : 'Pending',
      ekycDoneBy: w.ekycDoneBy ?? '',
      ekycDoneOn: w.ekycDoneOn ?? '',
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
    const cleanHead = form.headOfHouseholdName.trim();
    const cleanFatherHusband = form.fatherHusbandName.trim();
    const cleanDoneBy = form.ekycDoneBy.trim();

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
      setFormError('Name of Applicant zaroori hai.');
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
        `Applicant "${cleanName}" (Job Card: ${cleanJobCard}) VB-GRAM-G list mein pehle se maujood hai.`
      );
      return;
    }

    const combinedLocation =
      finalVillage && finalWard
        ? `${finalVillage} (${finalWard})`
        : finalVillage || finalWard || '';

    const existing = editingId ? vbWorkers.find((w) => w.id === editingId) : undefined;
    const finalEkycStatus: EkycStatus = form.ekycStatus;
    const payload: Omit<Worker, 'id'> = {
      workerCategory: 'vb-gram-g',
      name: cleanName,
      phone: existing?.phone ?? '',
      role: form.vbWorkerType,
      defaultDailyWage: getVbGramWorkerWage(data, form.vbWorkerType) || existing?.defaultDailyWage || 0,
      village: finalVillage,
      ward: finalWard,
      villageOrWard: combinedLocation,
      upiOrBank: existing?.upiOrBank ?? '',
      bankName: existing?.bankName,
      bankAccountNumber: existing?.bankAccountNumber,
      ifscCode: existing?.ifscCode,
      headOfHouseholdName: cleanHead,
      caste: form.caste,
      fatherHusbandName: cleanFatherHusband,
      gender: form.gender,
      jobCardNumber: cleanJobCard,
      disabled: form.disabled,
      vbWorkerType: form.vbWorkerType,
      ekycStatus: finalEkycStatus,
      ekycDoneBy: form.ekycStatus === 'Done' ? cleanDoneBy : cleanDoneBy,
      ekycDoneOn: form.ekycDoneOn.trim(),
      headOfFamily:
        cleanHead !== ''
          ? cleanHead.toLowerCase() === cleanName.toLowerCase()
          : Boolean(existing?.headOfFamily),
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

  // Bulk Upload handlers
  const openBulkModal = () => {
    setBulkError('');
    setBulkFileName('');
    setBulkRows([]);
    setBulkSelected({});
    setBulkMode('upsert');
    setBulkOpen(true);
  };

  const handleBulkFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBulkError('');
    setBulkParsing(true);
    setBulkFileName(file.name);
    try {
      const parsed = await parseVbWorkerFile(file);
      if (parsed.length === 0) {
        setBulkError('File mein koi valid data rows nahi mile. Please check template columns.');
        setBulkRows([]);
        setBulkSelected({});
      } else {
        setBulkRows(parsed);
        const sel: Record<number, boolean> = {};
        for (const r of parsed) {
          if (r.valid) sel[r.rowNumber] = true;
        }
        setBulkSelected(sel);
      }
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : 'Excel / CSV file parse karne mein error aaya.');
      setBulkRows([]);
      setBulkSelected({});
    } finally {
      setBulkParsing(false);
    }
  };

  const selectedBulkWorkers = useMemo(
    () => bulkRows.filter((r) => r.valid && bulkSelected[r.rowNumber]).map((r) => r.worker),
    [bulkRows, bulkSelected]
  );

  const validBulkCount = useMemo(() => bulkRows.filter((r) => r.valid).length, [bulkRows]);
  const invalidBulkCount = useMemo(() => bulkRows.filter((r) => !r.valid).length, [bulkRows]);

  const handleConfirmBulkImport = () => {
    if (selectedBulkWorkers.length === 0) return;
    if (onImportVbWorkersBulk) {
      const res = onImportVbWorkersBulk(selectedBulkWorkers, bulkMode);
      setImportNotice(
        `Bulk Import complete: ${res.added} new workers added, ${res.updated} existing workers updated.`
      );
    } else {
      let added = 0;
      for (const w of selectedBulkWorkers) {
        onAddWorker(w);
        added += 1;
      }
      setImportNotice(`Bulk Import complete: ${added} workers added.`);
    }
    setBulkOpen(false);
  };

  const exportExcel = () => {
    if (filteredWorkers.length === 0) return;
    const rows = filteredWorkers.map((w, idx) => ({
      SN: idx + 1,
      Village: w.village ?? '',
      Ward: w.ward ?? '',
      'Head of HouseHold - Name': w.headOfHouseholdName ?? (w.headOfFamily ? w.name : ''),
      Caste: w.caste ?? 'General',
      'Name of Applicant': w.name,
      'Father/Husband Name': w.fatherHusbandName ?? '',
      Gender: w.gender ?? '',
      'Job card number': w.jobCardNumber ?? '',
      Disabled: w.disabled ? 'Yes' : 'No',
      Category: w.vbWorkerType ?? 'Unskilled',
      'eKYC Status': isEkycDone(w.ekycStatus) ? 'Done' : 'Pending',
      'eKYC Done By': w.ekycDoneBy ?? '',
      'eKYC Done on': w.ekycDoneOn ?? '',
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
    casteFilter !== 'ALL' ||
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
            onClick={openBulkModal}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs sm:text-sm font-semibold shadow-xs"
          >
            <Upload className="w-4 h-4" /> Bulk Upload
          </button>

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

      {importNotice && (
        <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {importNotice}
          </span>
          <button
            type="button"
            onClick={() => setImportNotice('')}
            className="text-emerald-700 hover:text-emerald-900 font-bold px-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Total Applicants"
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
          label="Job Cards / Divyang"
          value={String(stats.uniqueJobCards)}
          sub={`Disabled (Yes): ${stats.disabledCount}`}
          icon={<IdCard className="w-5 h-5" />}
          tone="indigo"
        />
      </div>

      {/* Skilled / Unskilled Labour Wage Rate Bar */}
      <div className="bg-orange-50/70 border border-orange-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span className="font-bold text-orange-900 inline-flex items-center gap-1.5">
            <IndianRupee className="w-4 h-4 text-orange-600" />
            Labour Wage Rates (Auto-applied to VB-GRAM-G Projects):
          </span>
          <span className="text-slate-700">
            Skilled Labour:{' '}
            <strong className="text-slate-900 text-sm">{formatINR(vbRates.skilledWage)}/day</strong>
          </span>
          <span className="text-slate-700">
            Unskilled Labour:{' '}
            <strong className="text-slate-900 text-sm">{formatINR(vbRates.unskilledWage)}/day</strong>
          </span>
        </div>
        {onUpdateVbGramWageRates && (
          <button
            type="button"
            onClick={() => setWageModalOpen(true)}
            className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-xs shrink-0"
          >
            Set / Edit Wage Rates
          </button>
        )}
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
            placeholder="Search Applicant, HOH, Father/Husband, Job Card..."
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
          <option value="ALL">All Categories</option>
          <option value="Skilled">Skilled</option>
          <option value="Unskilled">Unskilled</option>
        </select>

        <select
          value={ekycFilter}
          onChange={(e) => {
            setEkycFilter(e.target.value as 'ALL' | 'Done' | 'Pending');
            setMobileFiltersOpen(false);
          }}
          className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
        >
          <option value="ALL">All eKYC Status</option>
          <option value="Done">Done</option>
          <option value="Pending">Pending</option>
        </select>

        <div className="flex gap-1.5">
          <select
            value={casteFilter}
            onChange={(e) => {
              setCasteFilter(e.target.value as WorkerCaste | 'ALL');
              setMobileFiltersOpen(false);
            }}
            className="flex-1 px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
          >
            <option value="ALL">Caste: All</option>
            {VB_CASTES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setVillageFilter('ALL');
                setTypeFilter('ALL');
                setEkycFilter('ALL');
                setCasteFilter('ALL');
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
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-3">
          <IdCard className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            No VB-GRAM-G workers registered yet
          </p>
          <p className="text-xs text-slate-500">
            Add workers individually or upload an Excel / CSV sheet using the template.
          </p>
          <div className="hidden sm:flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={openBulkModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              <Upload className="w-3.5 h-3.5" /> Bulk Upload Excel/CSV
            </button>
          </div>
        </div>
      ) : (
        <>
          {viewMode === 'table' && (
            <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-orange-50/70 border-b border-orange-100 text-slate-700 whitespace-nowrap">
                      <th className="py-3 px-2.5 font-bold">SN</th>
                      <th className="py-3 px-2.5 font-bold">Village</th>
                      <th className="py-3 px-2.5 font-bold">Ward</th>
                      <th className="py-3 px-2.5 font-bold">Head of HouseHold - Name</th>
                      <th className="py-3 px-2.5 font-bold">Caste</th>
                      <th className="py-3 px-2.5 font-bold">Name of Applicant</th>
                      <th className="py-3 px-2.5 font-bold">Father/Husband Name</th>
                      <th className="py-3 px-2.5 font-bold">Gender</th>
                      <th className="py-3 px-2.5 font-bold">Job card number</th>
                      <th className="py-3 px-2.5 font-bold text-center">Disabled</th>
                      <th className="py-3 px-2.5 font-bold">Category</th>
                      <th className="py-3 px-2.5 font-bold">eKYC Status</th>
                      <th className="py-3 px-2.5 font-bold">eKYC Done By</th>
                      <th className="py-3 px-2.5 font-bold">eKYC Done on</th>
                      <th className="py-3 px-2.5 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredWorkers.map((w, idx) => {
                      const wType: VbGramWorkerType =
                        w.vbWorkerType === 'Skilled' ? 'Skilled' : 'Unskilled';
                      const done = isEkycDone(w.ekycStatus);
                      const hohDisplay = w.headOfHouseholdName || (w.headOfFamily ? w.name : '—');
                      return (
                        <tr key={w.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-2.5 text-slate-400 font-semibold">{idx + 1}</td>
                          <td className="py-2.5 px-2.5 font-semibold text-slate-800 whitespace-nowrap">
                            {w.village || '—'}
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-600 whitespace-nowrap">
                            {w.ward || '—'}
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-700 whitespace-nowrap">
                            {hohDisplay}
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            {w.caste ? <Badge tone="slate">{w.caste}</Badge> : '—'}
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenHistory(w)}
                              className="font-bold text-slate-900 hover:text-orange-600 text-left"
                            >
                              {w.name}
                            </button>
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-600 whitespace-nowrap">
                            {w.fatherHusbandName || '—'}
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-700 whitespace-nowrap">
                            {w.gender || '—'}
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <span className="font-mono text-[11px] font-bold bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-200">
                              {w.jobCardNumber || '—'}
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                            <Badge tone={w.disabled ? 'rose' : 'slate'}>
                              {w.disabled ? 'Yes' : 'No'}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <Badge tone={wType === 'Skilled' ? 'indigo' : 'sky'}>{wType}</Badge>
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <Badge tone={done ? 'emerald' : 'amber'}>
                              {done ? 'Done' : 'Pending'}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-600 whitespace-nowrap">
                            {w.ekycDoneBy || '—'}
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-600 whitespace-nowrap font-mono text-[11px]">
                            {w.ekycDoneOn || '—'}
                          </td>
                          <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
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
              const done = isEkycDone(w.ekycStatus);
              const hohDisplay = w.headOfHouseholdName || (w.headOfFamily ? w.name : '—');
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
                        <Badge tone={done ? 'emerald' : 'amber'}>
                          eKYC: {done ? 'Done' : 'Pending'}
                        </Badge>
                        {w.disabled && <Badge tone="rose">Disabled: Yes</Badge>}
                      </div>
                      <h4 className="font-bold text-slate-900 text-base mt-1.5">{w.name}</h4>
                      {(w.fatherHusbandName || w.gender || w.caste) && (
                        <p className="text-xs text-slate-500 mt-0.5">
                          {[
                            w.fatherHusbandName ? `C/o ${w.fatherHusbandName}` : null,
                            w.gender,
                            w.caste,
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </p>
                      )}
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

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 rounded-xl p-2.5 text-xs border border-slate-100">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Village
                      </span>
                      <span className="font-semibold text-slate-800">{w.village || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Ward
                      </span>
                      <span className="font-semibold text-slate-800">{w.ward || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Head of Household
                      </span>
                      <span className="font-semibold text-slate-800">{hohDisplay}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        eKYC Info
                      </span>
                      <span className="font-semibold text-slate-700">
                        {w.ekycDoneBy || w.ekycDoneOn
                          ? [w.ekycDoneBy, w.ekycDoneOn].filter(Boolean).join(' • ')
                          : done
                          ? 'Done'
                          : 'Pending'}
                      </span>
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

      {/* Add / Edit VB-GRAM-G Worker Modal (13 exact fields) */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit VB-GRAM-G Worker' : 'Add VB-GRAM-G Worker'}
        subtitle="Register applicant details, Job Card, Caste, Category & eKYC verification"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {formError}
            </div>
          )}

          {/* 1. Village & 2. Dependent Ward */}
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
                <label className="block text-xs font-semibold text-slate-700">Ward</label>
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
                    {form.village ? 'Select Ward' : 'Select Village First'}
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

          {/* 3. Head of HouseHold - Name & 4. Caste */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Head of HouseHold - Name
              </label>
              <input
                type="text"
                value={form.headOfHouseholdName}
                onChange={(e) => setForm({ ...form, headOfHouseholdName: e.target.value })}
                placeholder="Enter Head of Household Name"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Caste *</label>
              <select
                value={form.caste}
                onChange={(e) => setForm({ ...form, caste: e.target.value as WorkerCaste })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
              >
                {VB_CASTES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 5. Name of Applicant & 6. Father/Husband Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Name of Applicant *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Enter Applicant Full Name"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Father/Husband Name
              </label>
              <input
                type="text"
                value={form.fatherHusbandName}
                onChange={(e) => setForm({ ...form, fatherHusbandName: e.target.value })}
                placeholder="Enter Father or Husband Name"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* 7. Gender, 8. Job card number, 9. Disabled */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gender *</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as WorkerGender })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
              >
                {VB_GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Job card number *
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Disabled *</label>
              <select
                value={form.disabled ? 'Yes' : 'No'}
                onChange={(e) => setForm({ ...form, disabled: e.target.value === 'Yes' })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
              >
                <option value="No">No</option>
                <option value="Yes">Yes</option>
              </select>
            </div>
          </div>

          {/* 10. Category, 11. eKYC Status, 12. eKYC Done By, 13. eKYC Done on */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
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
                onChange={(e) => {
                  const next = e.target.value as 'Done' | 'Pending';
                  setForm((prev) => ({
                    ...prev,
                    ekycStatus: next,
                    ekycDoneOn: next === 'Done' && !prev.ekycDoneOn ? getTodayISO() : prev.ekycDoneOn,
                  }));
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
              >
                <option value="Done">Done</option>
                <option value="Pending">Pending</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                eKYC Done By
              </label>
              <input
                type="text"
                value={form.ekycDoneBy}
                onChange={(e) => setForm({ ...form, ekycDoneBy: e.target.value })}
                placeholder="Verifier / Officer Name"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                eKYC Done on
              </label>
              <input
                type="date"
                value={form.ekycDoneOn}
                onChange={(e) => setForm({ ...form, ekycDoneOn: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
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

      {/* Bulk Upload VB-GRAM-G Workers Modal */}
      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Upload VB-GRAM-G Workers"
        subtitle="Download Excel/CSV template with exact 13 fields, fill worker records, and upload"
        maxWidth="max-w-5xl"
      >
        <div className="space-y-4">
          {/* Step 1: Download Template */}
          <div className="bg-orange-50/70 border border-orange-200 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-orange-600" />
                Step 1: Download Official Bulk Upload Template
              </p>
              <p className="text-[11px] text-slate-600">
                Includes all 13 columns: Village, Ward, Head of HouseHold - Name, Caste, Name of
                Applicant, Father/Husband Name, Gender, Job card number, Disabled, Category, eKYC
                Status, eKYC Done By, eKYC Done on
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => downloadVbWorkerTemplate('xlsx')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
              >
                <Download className="w-3.5 h-3.5" /> Excel Template (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => downloadVbWorkerTemplate('csv')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
            </div>
          </div>

          {/* Step 2: Upload & Duplicate Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleBulkFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={bulkParsing}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-xs disabled:opacity-60"
              >
                <Upload className="w-4 h-4" />
                {bulkParsing ? 'Reading File...' : bulkFileName ? 'Choose Different File' : 'Upload Excel / CSV File'}
              </button>
              {bulkFileName && (
                <span className="text-xs font-semibold text-slate-700">
                  Selected: <span className="font-mono text-slate-900">{bulkFileName}</span>
                </span>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                If Job Card + Applicant already exists
              </label>
              <select
                value={bulkMode}
                onChange={(e) => setBulkMode(e.target.value as 'upsert' | 'skipDuplicates')}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
              >
                <option value="upsert">Update Existing &amp; Add New</option>
                <option value="skipDuplicates">Skip Duplicates (Add New Only)</option>
              </select>
            </div>
          </div>

          {bulkError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {bulkError}
            </div>
          )}

          {/* Step 3: Preview Parsed Rows */}
          {bulkRows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <Badge tone="slate">Total Rows: {bulkRows.length}</Badge>
                  <Badge tone="emerald">Valid: {validBulkCount}</Badge>
                  {invalidBulkCount > 0 && (
                    <Badge tone="rose">Invalid (Skipped): {invalidBulkCount}</Badge>
                  )}
                </div>
                <span className="text-slate-600 font-semibold">
                  Selected to Import: <strong className="text-slate-900">{selectedBulkWorkers.length}</strong>
                </span>
              </div>

              <div className="max-h-72 overflow-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead className="sticky top-0 bg-slate-100 text-slate-700 z-10 whitespace-nowrap">
                    <tr>
                      <th className="py-2 px-2.5">
                        <input
                          type="checkbox"
                          checked={
                            validBulkCount > 0 && selectedBulkWorkers.length === validBulkCount
                          }
                          onChange={(e) => {
                            const next: Record<number, boolean> = {};
                            for (const r of bulkRows) {
                              if (r.valid) next[r.rowNumber] = e.target.checked;
                            }
                            setBulkSelected(next);
                          }}
                        />
                      </th>
                      <th className="py-2 px-2 font-bold">Row</th>
                      <th className="py-2 px-2 font-bold">Village / Ward</th>
                      <th className="py-2 px-2 font-bold">Applicant &amp; HOH</th>
                      <th className="py-2 px-2 font-bold">Father/Husband</th>
                      <th className="py-2 px-2 font-bold">Caste / Gender</th>
                      <th className="py-2 px-2 font-bold">Job Card</th>
                      <th className="py-2 px-2 font-bold">Cat / Dis</th>
                      <th className="py-2 px-2 font-bold">eKYC</th>
                      <th className="py-2 px-2 font-bold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bulkRows.map((row) => (
                      <tr
                        key={row.rowNumber}
                        className={row.valid ? 'hover:bg-slate-50' : 'bg-rose-50/70'}
                      >
                        <td className="py-1.5 px-2.5">
                          <input
                            type="checkbox"
                            disabled={!row.valid}
                            checked={Boolean(bulkSelected[row.rowNumber])}
                            onChange={(e) =>
                              setBulkSelected((prev) => ({
                                ...prev,
                                [row.rowNumber]: e.target.checked,
                              }))
                            }
                          />
                        </td>
                        <td className="py-1.5 px-2 font-mono text-slate-500">#{row.rowNumber}</td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {row.worker.village || '—'}
                          {row.worker.ward ? ` (${row.worker.ward})` : ''}
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="font-bold text-slate-900">{row.worker.name || '—'}</div>
                          {row.worker.headOfHouseholdName && (
                            <div className="text-[10px] text-slate-500">
                              HOH: {row.worker.headOfHouseholdName}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-slate-600">
                          {row.worker.fatherHusbandName || '—'}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {row.worker.caste} • {row.worker.gender}
                        </td>
                        <td className="py-1.5 px-2 font-mono font-semibold whitespace-nowrap">
                          {row.worker.jobCardNumber || '—'}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {row.worker.vbWorkerType}
                          {row.worker.disabled ? ' • Disabled' : ''}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          <Badge tone={row.worker.ekycStatus === 'Done' ? 'emerald' : 'amber'}>
                            {row.worker.ekycStatus}
                          </Badge>
                          {row.worker.ekycDoneBy && (
                            <div className="text-[10px] text-slate-500">{row.worker.ekycDoneBy}</div>
                          )}
                        </td>
                        <td className="py-1.5 px-2">
                          {row.valid ? (
                            <span className="text-emerald-700 font-bold">Ready</span>
                          ) : (
                            <span className="text-rose-700 font-semibold">
                              {row.errors.join(', ')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setBulkOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedBulkWorkers.length === 0}
              onClick={handleConfirmBulkImport}
              className="px-5 py-2 rounded-xl text-sm font-bold bg-orange-600 hover:bg-orange-700 text-white disabled:opacity-50"
            >
              Import {selectedBulkWorkers.length} Workers
            </button>
          </div>
        </div>
      </Modal>

      {onUpdateVbGramWageRates && (
        <VbWageRatesModal
          open={wageModalOpen}
          onClose={() => setWageModalOpen(false)}
          currentRates={vbRates}
          onSave={onUpdateVbGramWageRates}
        />
      )}
    </div>
  );
};
