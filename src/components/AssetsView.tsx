import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Building2,
  Camera,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Filter,
  Image as ImageIcon,
  Landmark,
  LayoutGrid,
  LocateFixed,
  MapPin,
  Plus,
  Search,
  Table2,
  Trash2,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AssetCategoryCode,
  AssetStatus,
  AssetType,
  DigiGramData,
  GramAsset,
} from '../types';
import {
  ASSET_CUSTODIAN_ROLES,
  ASSET_FINANCIAL_YEARS,
  ASSET_FUNDING_SOURCES,
  ASSET_MASTER_CATALOG,
  ASSET_STATUSES,
  ASSET_TYPES,
  generateNextAssetId,
  getCategoriesForType,
  getCategoryByCode,
} from '../utils/assetsCatalog';
import { formatCompactINR, formatDateIN, formatINR, getTodayISO } from '../utils/format';
import { getDropdownOptions, getVillageWardOptions } from '../utils/lists';
import { resizeLogoFileToDataUrl } from '../utils/portalSetup';
import { sanitizeIntegerInput, sanitizePhoneInput, validatePhone10 } from '../utils/validation';
import { Badge, Modal, StatCard } from './ui/Primitives';

interface AssetsViewProps {
  data: DigiGramData;
  canManage: boolean;
  onAddAsset: (asset: Omit<GramAsset, 'id' | 'createdAt'>) => GramAsset;
  onUpdateAsset: (id: string, patch: Partial<GramAsset>) => void;
  onDeleteAsset: (id: string) => void;
}

const STATUS_BADGE_TONE: Record<AssetStatus, 'emerald' | 'amber' | 'rose' | 'slate'> = {
  'Functional (Working)': 'emerald',
  'Needs Repair': 'amber',
  'Damaged / Non-Functional': 'rose',
  'Written-Off': 'slate',
};

const TYPE_BADGE_TONE: Record<AssetType, 'indigo' | 'sky' | 'emerald'> = {
  Immovable: 'indigo',
  Movable: 'sky',
  'Natural & Land': 'emerald',
};

interface AssetFormState {
  gramSabha: string;
  assetType: AssetType;
  categoryCode: AssetCategoryCode;
  assetName: string;
  customAssetName: string;
  customTitle: string;
  village: string;
  ward: string;
  fundingSource: string;
  financialYear: string;
  completionDate: string;
  totalCostText: string;
  latitude: string;
  longitude: string;
  beforePhotoUrl: string;
  afterPhotoUrl: string;
  status: AssetStatus;
  custodianRole: string;
  custodianName: string;
  custodianPhone: string;
  linkedProjectId: string;
  notes: string;
}

function createInitialForm(data: DigiGramData): AssetFormState {
  const defaultGramSabha = getDropdownOptions(data, 'gramSabhas')[0] ?? 'Diusi';
  const defaultVillage = getDropdownOptions(data, 'villages')[0] ?? 'Diusi';
  const defaultWards = getVillageWardOptions(data, defaultVillage);
  const firstCat = ASSET_MASTER_CATALOG[0];

  return {
    gramSabha: defaultGramSabha,
    assetType: firstCat.assetType,
    categoryCode: firstCat.code,
    assetName: firstCat.items[0] ?? '',
    customAssetName: '',
    customTitle: '',
    village: defaultVillage,
    ward: defaultWards[0] ?? '',
    fundingSource: ASSET_FUNDING_SOURCES[0],
    financialYear: '2026-2027',
    completionDate: getTodayISO(),
    totalCostText: '',
    latitude: '',
    longitude: '',
    beforePhotoUrl: '',
    afterPhotoUrl: '',
    status: 'Functional (Working)',
    custodianRole: ASSET_CUSTODIAN_ROLES[2] ?? 'Pradhan / Secretary',
    custodianName: '',
    custodianPhone: '',
    linkedProjectId: '',
    notes: '',
  };
}

export const AssetsView: React.FC<AssetsViewProps> = ({
  data,
  canManage,
  onAddAsset,
  onUpdateAsset,
  onDeleteAsset,
}) => {
  const assets = data.assets ?? [];

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<AssetType | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<AssetCategoryCode | 'ALL'>('ALL');
  const [villageFilter, setVillageFilter] = useState<string>('ALL');
  const [schemeFilter, setSchemeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<AssetStatus | 'ALL'>('ALL');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<GramAsset | null>(null);
  const [detailAsset, setDetailAsset] = useState<GramAsset | null>(null);
  const [form, setForm] = useState<AssetFormState>(() => createInitialForm(data));
  const [formError, setFormError] = useState('');
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'error'>('idle');
  const [gpsMessage, setGpsMessage] = useState('');

  const beforeFileRef = useRef<HTMLInputElement>(null);
  const afterFileRef = useRef<HTMLInputElement>(null);

  const villageOptions = useMemo(() => getDropdownOptions(data, 'villages'), [data]);
  const gramSabhaOptions = useMemo(() => getDropdownOptions(data, 'gramSabhas'), [data]);

  const categoriesForFilter = useMemo(
    () =>
      typeFilter === 'ALL'
        ? ASSET_MASTER_CATALOG
        : ASSET_MASTER_CATALOG.filter((c) => c.assetType === typeFilter),
    [typeFilter]
  );

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (typeFilter !== 'ALL' && a.assetType !== typeFilter) return false;
      if (categoryFilter !== 'ALL' && a.categoryCode !== categoryFilter) return false;
      if (villageFilter !== 'ALL' && a.village !== villageFilter) return false;
      if (schemeFilter !== 'ALL' && a.fundingSource !== schemeFilter) return false;
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.assetCode.toLowerCase().includes(q) ||
        a.assetName.toLowerCase().includes(q) ||
        (a.customTitle ?? '').toLowerCase().includes(q) ||
        a.categoryName.toLowerCase().includes(q) ||
        a.village.toLowerCase().includes(q) ||
        a.custodianName.toLowerCase().includes(q)
      );
    });
  }, [assets, typeFilter, categoryFilter, villageFilter, schemeFilter, statusFilter, search]);

  const stats = useMemo(() => {
    let totalCost = 0;
    let immovable = 0;
    let movable = 0;
    let land = 0;
    let functional = 0;
    let attention = 0;

    for (const a of filteredAssets) {
      totalCost += a.totalCost || 0;
      if (a.assetType === 'Immovable') immovable += 1;
      else if (a.assetType === 'Movable') movable += 1;
      else land += 1;

      if (a.status === 'Functional (Working)') functional += 1;
      if (a.status === 'Needs Repair' || a.status === 'Damaged / Non-Functional') attention += 1;
    }

    return { totalCost, immovable, movable, land, functional, attention };
  }, [filteredAssets]);

  const formCategories = useMemo(() => getCategoriesForType(form.assetType), [form.assetType]);
  const activeFormCategory = useMemo(
    () => getCategoryByCode(form.categoryCode),
    [form.categoryCode]
  );
  const availableWards = useMemo(
    () => getVillageWardOptions(data, form.village),
    [data, form.village]
  );

  const previewAssetCode = useMemo(() => {
    if (
      editingAsset &&
      editingAsset.village === form.village &&
      editingAsset.categoryCode === form.categoryCode &&
      editingAsset.financialYear === form.financialYear
    ) {
      return editingAsset.assetCode;
    }
    return generateNextAssetId(
      form.village,
      form.gramSabha,
      form.categoryCode,
      form.financialYear,
      assets,
      editingAsset?.id
    );
  }, [editingAsset, form.village, form.gramSabha, form.categoryCode, form.financialYear, assets]);

  const openNewModal = () => {
    if (!canManage) return;
    setEditingAsset(null);
    setForm(createInitialForm(data));
    setFormError('');
    setGpsStatus('idle');
    setGpsMessage('');
    setModalOpen(true);
  };

  const openEditModal = (asset: GramAsset) => {
    if (!canManage) return;
    const cat = getCategoryByCode(asset.categoryCode);
    const inCatalog = cat.items.includes(asset.assetName);

    setEditingAsset(asset);
    setForm({
      gramSabha: asset.gramSabha || 'Diusi',
      assetType: asset.assetType,
      categoryCode: asset.categoryCode,
      assetName: inCatalog ? asset.assetName : '__CUSTOM__',
      customAssetName: inCatalog ? '' : asset.assetName,
      customTitle: asset.customTitle ?? '',
      village: asset.village,
      ward: asset.ward,
      fundingSource: asset.fundingSource || ASSET_FUNDING_SOURCES[0],
      financialYear: asset.financialYear || '2026-2027',
      completionDate: asset.completionDate ?? '',
      totalCostText: asset.totalCost > 0 ? String(asset.totalCost) : '',
      latitude: asset.latitude ?? '',
      longitude: asset.longitude ?? '',
      beforePhotoUrl: asset.beforePhotoUrl ?? '',
      afterPhotoUrl: asset.afterPhotoUrl ?? '',
      status: asset.status,
      custodianRole: asset.custodianRole || ASSET_CUSTODIAN_ROLES[0],
      custodianName: asset.custodianName || '',
      custodianPhone: asset.custodianPhone ?? '',
      linkedProjectId: asset.linkedProjectId ?? '',
      notes: asset.notes ?? '',
    });
    setFormError('');
    setGpsStatus('idle');
    setGpsMessage('');
    setModalOpen(true);
  };

  const handleAssetTypeChange = (nextType: AssetType) => {
    const cats = getCategoriesForType(nextType);
    const firstCat = cats[0] ?? ASSET_MASTER_CATALOG[0];
    setForm((prev) => ({
      ...prev,
      assetType: nextType,
      categoryCode: firstCat.code,
      assetName: firstCat.items[0] ?? '',
      customAssetName: '',
    }));
  };

  const handleCategoryChange = (nextCode: AssetCategoryCode) => {
    const cat = getCategoryByCode(nextCode);
    setForm((prev) => ({
      ...prev,
      assetType: cat.assetType,
      categoryCode: cat.code,
      assetName: cat.items[0] ?? '',
      customAssetName: '',
    }));
  };

  const handleVillageChange = (village: string) => {
    const wards = getVillageWardOptions(data, village);
    setForm((prev) => ({
      ...prev,
      village,
      ward: wards.length === 1 ? wards[0] : wards.includes(prev.ward) ? prev.ward : wards[0] ?? '',
    }));
  };

  const handleCaptureGPS = () => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsMessage('Device GPS supported nahi hai.');
      return;
    }
    setGpsStatus('locating');
    setGpsMessage('GPS location fetch ho rahi hai...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        }));
        setGpsStatus('idle');
        setGpsMessage(`GPS captured (±${Math.round(pos.coords.accuracy)}m)`);
      },
      (err) => {
        setGpsStatus('error');
        setGpsMessage(err.message || 'Location permission allow karein.');
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handlePhotoUpload = async (
    kind: 'before' | 'after',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please select a valid image file (JPG, PNG, WebP).');
      return;
    }
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file, 960);
      setForm((prev) =>
        kind === 'before' ? { ...prev, beforePhotoUrl: dataUrl } : { ...prev, afterPhotoUrl: dataUrl }
      );
    } catch {
      setFormError('Photo compress/upload karne mein error aaya.');
    }
    if (kind === 'before' && beforeFileRef.current) beforeFileRef.current.value = '';
    if (kind === 'after' && afterFileRef.current) afterFileRef.current.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedAssetName =
      form.assetName === '__CUSTOM__' ? form.customAssetName.trim() : form.assetName.trim();

    if (!resolvedAssetName) {
      setFormError('Please select or enter Asset Name.');
      return;
    }
    if (!form.village.trim()) {
      setFormError('Please select Village Name.');
      return;
    }
    const phoneErr = validatePhone10(form.custodianPhone, false);
    if (phoneErr) {
      setFormError(`Custodian ${phoneErr}`);
      return;
    }

    const totalCost = Number(form.totalCostText || '0');
    const payload: Omit<GramAsset, 'id' | 'createdAt'> = {
      assetCode: previewAssetCode,
      gramSabha: form.gramSabha.trim() || 'Diusi',
      assetType: form.assetType,
      categoryCode: form.categoryCode,
      categoryName: activeFormCategory.name,
      assetName: resolvedAssetName,
      customTitle: form.customTitle.trim() || undefined,
      village: form.village.trim(),
      ward: form.ward.trim(),
      fundingSource: form.fundingSource.trim() || 'Other',
      financialYear: form.financialYear,
      completionDate: form.completionDate || undefined,
      totalCost: Number.isFinite(totalCost) && totalCost >= 0 ? Math.round(totalCost) : 0,
      latitude: form.latitude.trim() || undefined,
      longitude: form.longitude.trim() || undefined,
      beforePhotoUrl: form.beforePhotoUrl || undefined,
      afterPhotoUrl: form.afterPhotoUrl || undefined,
      status: form.status,
      custodianRole: form.custodianRole.trim() || undefined,
      custodianName: form.custodianName.trim() || form.custodianRole || 'Gram Panchayat',
      custodianPhone: sanitizePhoneInput(form.custodianPhone) || undefined,
      linkedProjectId: form.linkedProjectId || undefined,
      notes: form.notes.trim() || undefined,
    };

    if (editingAsset) {
      onUpdateAsset(editingAsset.id, payload);
    } else {
      onAddAsset(payload);
    }
    setModalOpen(false);
  };

  const exportAssetsExcel = () => {
    if (filteredAssets.length === 0) return;
    const rows = filteredAssets.map((a, idx) => ({
      SN: idx + 1,
      'Asset ID': a.assetCode,
      'Gram Sabha': a.gramSabha,
      'Asset Type': a.assetType,
      Category: `${a.categoryName} (${a.categoryCode})`,
      'Asset Name': a.assetName,
      'Landmark / Detail': a.customTitle ?? '',
      'Village Name': a.village,
      'Ward No.': a.ward,
      'Scheme / Funding Source': a.fundingSource,
      'Financial Year': a.financialYear,
      'Completion Date': a.completionDate ?? '',
      'Total Cost (INR)': a.totalCost,
      Latitude: a.latitude ?? '',
      Longitude: a.longitude ?? '',
      Status: a.status,
      'Custodian Role': a.custodianRole ?? '',
      'Custodian Name': a.custodianName,
      'Custodian Phone': a.custodianPhone ?? '',
      Notes: a.notes ?? '',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'AssetsRegister');
    XLSX.writeFile(wb, `DigiGram_Assets_Register_${getTodayISO()}.xlsx`);
  };

  const hasActiveFilters =
    typeFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    villageFilter !== 'ALL' ||
    schemeFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    search.trim() !== '';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Gram Sabha Assets Register ({filteredAssets.length})
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            3-Level Asset Directory: Immovable, Movable &amp; Panchayat Land with GPS, Photos &amp; Custodian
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
            className={`sm:hidden inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors ${
              mobileFiltersOpen || hasActiveFilters
                ? 'bg-orange-50 text-orange-700 border-orange-300'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            <Filter className="w-4 h-4" /> Filter
          </button>

          {filteredAssets.length > 0 && (
            <button
              type="button"
              onClick={exportAssetsExcel}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-xs"
            >
              <Download className="w-4 h-4" /> Export Excel
            </button>
          )}

          {canManage && (
            <button
              type="button"
              onClick={openNewModal}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs sm:text-sm shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Register Asset
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Registered Assets"
          value={String(filteredAssets.length)}
          sub={`Imm: ${stats.immovable} • Mov: ${stats.movable} • Land: ${stats.land}`}
          icon={<Landmark className="w-5 h-5" />}
          tone="orange"
        />
        <StatCard
          label="Total Asset Value"
          value={formatCompactINR(stats.totalCost)}
          sub={`Full: ${formatINR(stats.totalCost)}`}
          icon={<Building2 className="w-5 h-5" />}
          tone="indigo"
        />
        <StatCard
          label="Functional Assets"
          value={String(stats.functional)}
          sub={
            filteredAssets.length > 0
              ? `${((stats.functional / filteredAssets.length) * 100).toFixed(0)}% working condition`
              : 'No assets yet'
          }
          icon={<CheckCircle2 className="w-5 h-5" />}
          tone="emerald"
        />
        <StatCard
          label="Needs Repair / Damaged"
          value={String(stats.attention)}
          sub="Inspection / maintenance needed"
          icon={<Wrench className="w-5 h-5" />}
          tone={stats.attention > 0 ? 'amber' : 'emerald'}
        />
      </div>

      {/* Filters Bar (Always open on sm+, toggled on mobile) */}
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
            placeholder="Search Asset ID, Name, Village, Custodian..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:ring-2 focus:ring-orange-500 outline-none"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as AssetType | 'ALL');
            setCategoryFilter('ALL');
            setMobileFiltersOpen(false);
          }}
          className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
        >
          <option value="ALL">All Asset Types</option>
          {ASSET_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value as AssetCategoryCode | 'ALL');
            setMobileFiltersOpen(false);
          }}
          className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
        >
          <option value="ALL">All Categories</option>
          {categoriesForFilter.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name} ({c.code})
            </option>
          ))}
        </select>

        <select
          value={villageFilter}
          onChange={(e) => {
            setVillageFilter(e.target.value);
            setMobileFiltersOpen(false);
          }}
          className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
        >
          <option value="ALL">All Villages</option>
          {villageOptions.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>

        <div className="flex gap-1.5">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as AssetStatus | 'ALL');
              setMobileFiltersOpen(false);
            }}
            className="flex-1 px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
          >
            <option value="ALL">All Status</option>
            {ASSET_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setTypeFilter('ALL');
                setCategoryFilter('ALL');
                setVillageFilter('ALL');
                setSchemeFilter('ALL');
                setStatusFilter('ALL');
                setSearch('');
                setMobileFiltersOpen(false);
              }}
              title="Reset filters"
              className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Assets List / Table */}
      {filteredAssets.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
          <Landmark className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">No Gram Sabha assets registered yet</p>
          <p className="text-xs text-slate-500">
            Click &quot;Register Asset&quot; to register Buildings, Roads, Water Sources, Streetlights, Tools or Panchayat Land.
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
                      <th className="py-3 px-3 font-bold">Asset ID</th>
                      <th className="py-3 px-3 font-bold">Asset &amp; Hierarchy</th>
                      <th className="py-3 px-3 font-bold">Village / Ward</th>
                      <th className="py-3 px-3 font-bold">Funding &amp; FY</th>
                      <th className="py-3 px-3 font-bold text-right">Total Cost</th>
                      <th className="py-3 px-3 font-bold text-center">GPS / Photos</th>
                      <th className="py-3 px-3 font-bold text-center">Status</th>
                      <th className="py-3 px-3 font-bold">Custodian</th>
                      <th className="py-3 px-3 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAssets.map((a) => {
                      const hasGps = Boolean(a.latitude && a.longitude);
                      const photoCount = (a.beforePhotoUrl ? 1 : 0) + (a.afterPhotoUrl ? 1 : 0);
                      return (
                        <tr key={a.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setDetailAsset(a)}
                              className="font-mono text-[11px] font-bold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md hover:bg-orange-100"
                            >
                              {a.assetCode}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 min-w-[220px]">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Badge tone={TYPE_BADGE_TONE[a.assetType]}>{a.assetType}</Badge>
                              <span className="text-[11px] text-slate-500 font-semibold">
                                {a.categoryName}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setDetailAsset(a)}
                              className="font-bold text-slate-900 hover:text-orange-600 text-left mt-1 block"
                            >
                              {a.assetName}
                              {a.customTitle ? ` — ${a.customTitle}` : ''}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-800">{a.village}</div>
                            <div className="text-[11px] text-slate-500">
                              {a.ward || a.gramSabha}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-800">{a.fundingSource}</div>
                            <div className="text-[11px] text-slate-500">
                              FY {a.financialYear}
                              {a.completionDate ? ` • ${formatDateIN(a.completionDate)}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                            {formatINR(a.totalCost)}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {hasGps ? (
                                <a
                                  href={`https://maps.google.com/?q=${a.latitude},${a.longitude}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  title={`${a.latitude}, ${a.longitude}`}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200"
                                >
                                  <MapPin className="w-3 h-3" /> GPS
                                </a>
                              ) : (
                                <span className="text-[10px] text-slate-400">No GPS</span>
                              )}
                              {photoCount > 0 && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-bold border border-sky-200">
                                  <ImageIcon className="w-3 h-3" /> {photoCount}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <Badge tone={STATUS_BADGE_TONE[a.status]}>{a.status}</Badge>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-800">{a.custodianName}</div>
                            {a.custodianRole && (
                              <div className="text-[11px] text-slate-400">{a.custodianRole}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setDetailAsset(a)}
                                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold"
                              >
                                View
                              </button>
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(a)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-orange-700 hover:bg-orange-50"
                                  title="Edit asset"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeleteAsset(a.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                title="Delete asset"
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
                ? 'grid grid-cols-1 gap-3.5 md:hidden'
                : 'grid grid-cols-1 md:grid-cols-2 gap-4'
            }
          >
            {filteredAssets.map((a) => {
              const hasGps = Boolean(a.latitude && a.longitude);
              const photoCount = (a.beforePhotoUrl ? 1 : 0) + (a.afterPhotoUrl ? 1 : 0);
              return (
                <div
                  key={a.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md">
                        {a.assetCode}
                      </span>
                      <Badge tone={TYPE_BADGE_TONE[a.assetType]}>{a.assetType}</Badge>
                      <Badge tone={STATUS_BADGE_TONE[a.status]}>{a.status}</Badge>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => openEditModal(a)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-orange-700 hover:bg-orange-50"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteAsset(a.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold text-slate-500">{a.categoryName}</p>
                    <h3
                      onClick={() => setDetailAsset(a)}
                      className="text-base font-bold text-slate-900 mt-0.5 cursor-pointer hover:text-orange-600"
                    >
                      {a.assetName}
                      {a.customTitle ? ` — ${a.customTitle}` : ''}
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-slate-50 rounded-xl p-2.5 text-xs border border-slate-100">
                    <div>
                      <span className="text-[10px] uppercase text-slate-400 font-bold block">
                        Location
                      </span>
                      <span className="font-semibold text-slate-800">
                        {a.village} {a.ward ? `• ${a.ward}` : ''}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] uppercase text-slate-400 font-bold block">
                        Total Cost
                      </span>
                      <span className="font-bold text-slate-900">{formatINR(a.totalCost)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-slate-400 font-bold block">
                        Scheme &amp; FY
                      </span>
                      <span className="font-semibold text-slate-700">
                        {a.fundingSource} ({a.financialYear})
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] uppercase text-slate-400 font-bold block">
                        Custodian
                      </span>
                      <span className="font-semibold text-slate-700">{a.custodianName}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2 text-[11px]">
                      {hasGps && (
                        <a
                          href={`https://maps.google.com/?q=${a.latitude},${a.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200"
                        >
                          <MapPin className="w-3 h-3" /> Map
                        </a>
                      )}
                      {photoCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 text-sky-700 font-semibold border border-sky-200">
                          <Camera className="w-3 h-3" /> {photoCount} Photo(s)
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailAsset(a)}
                      className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
                    >
                      View Asset
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Register / Edit Asset Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingAsset ? `Edit Asset — ${editingAsset.assetCode}` : 'Register New Gram Sabha Asset'}
        subtitle="Select 3-Level Hierarchy (Type → Category → Asset Name), Village, GPS & Photos"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Auto-Generated Asset ID Preview Banner */}
          <div className="bg-orange-50/90 border border-orange-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-orange-700 block">
                Auto-Generated Asset ID
              </span>
              <span className="font-mono text-base sm:text-lg font-extrabold text-slate-900">
                {previewAssetCode}
              </span>
            </div>
            <Badge tone={TYPE_BADGE_TONE[form.assetType]}>
              {form.assetType} • {form.categoryCode}
            </Badge>
          </div>

          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {formError}
            </div>
          )}

          {/* 3-Level Hierarchy Selection */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
            <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              3-Level Asset Hierarchy
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Level 1: Asset Type *
                </label>
                <select
                  value={form.assetType}
                  onChange={(e) => handleAssetTypeChange(e.target.value as AssetType)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold"
                >
                  {ASSET_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Level 2: Category (Code) *
                </label>
                <select
                  value={form.categoryCode}
                  onChange={(e) => handleCategoryChange(e.target.value as AssetCategoryCode)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold"
                >
                  {formCategories.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Level 3: Asset Name *
                </label>
                <select
                  value={form.assetName}
                  onChange={(e) => setForm({ ...form, assetName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold"
                >
                  {activeFormCategory.items.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Other / Custom Asset</option>
                </select>
              </div>
            </div>

            {form.assetName === '__CUSTOM__' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Custom Asset Name *
                </label>
                <input
                  type="text"
                  value={form.customAssetName}
                  onChange={(e) => setForm({ ...form, customAssetName: e.target.value })}
                  placeholder="Enter custom asset name"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Specific Name / Landmark / Tok (Optional)
              </label>
              <input
                type="text"
                value={form.customTitle}
                onChange={(e) => setForm({ ...form, customTitle: e.target.value })}
                placeholder="e.g., Near Primary School / Mall Tok / Pole #4"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              />
            </div>
          </div>

          {/* Location: Gram Sabha, Village, Ward */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gram Sabha</label>
              <select
                value={form.gramSabha}
                onChange={(e) => setForm({ ...form, gramSabha: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {gramSabhaOptions.map((gs) => (
                  <option key={gs} value={gs}>
                    {gs}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Village / Gaon Name *
              </label>
              <select
                value={form.village}
                onChange={(e) => handleVillageChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
              >
                {villageOptions.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ward / Tok Name
              </label>
              {availableWards.length > 0 ? (
                <select
                  value={form.ward}
                  onChange={(e) => setForm({ ...form, ward: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="">-- Select Ward --</option>
                  {availableWards.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={form.ward}
                  onChange={(e) => setForm({ ...form, ward: e.target.value })}
                  placeholder="Ward / Tok"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              )}
            </div>
          </div>

          {/* Scheme, Financial Year, Completion Date & Cost */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Scheme / Funding Source *
              </label>
              <select
                value={form.fundingSource}
                onChange={(e) => setForm({ ...form, fundingSource: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {ASSET_FUNDING_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Financial Year *
              </label>
              <select
                value={form.financialYear}
                onChange={(e) => setForm({ ...form, financialYear: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
              >
                {ASSET_FINANCIAL_YEARS.map((fy) => (
                  <option key={fy} value={fy}>
                    {fy}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Completion / Purchase Date
              </label>
              <input
                type="date"
                value={form.completionDate}
                onChange={(e) => setForm({ ...form, completionDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total Cost (₹) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={form.totalCostText}
                onChange={(e) => setForm({ ...form, totalCostText: sanitizeIntegerInput(e.target.value) })}
                placeholder="e.g., 350000"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
              />
            </div>
          </div>

          {/* Geo-Location & Before/After Photos */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-800">
                  Geo-Location (Lat / Lng) &amp; Asset Photos (Before / After)
                </p>
                {gpsMessage && (
                  <p
                    className={`text-[11px] font-semibold mt-0.5 ${
                      gpsStatus === 'error' ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {gpsMessage}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleCaptureGPS}
                disabled={gpsStatus === 'locating'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                {gpsStatus === 'locating' ? 'Fetching GPS...' : 'Capture Current GPS'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Latitude
                </label>
                <input
                  type="text"
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                  placeholder="e.g., 30.123456"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Longitude
                </label>
                <input
                  type="text"
                  value={form.longitude}
                  onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                  placeholder="e.g., 78.654321"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Before Photo */}
              <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {form.beforePhotoUrl ? (
                    <img
                      src={form.beforePhotoUrl}
                      alt="Before"
                      className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                      <Camera className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800">Before Photo</p>
                    <p className="text-[10px] text-slate-400">Work start / prior state</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => beforeFileRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-orange-50 hover:text-orange-700 text-xs font-semibold"
                  >
                    {form.beforePhotoUrl ? 'Change' : 'Upload'}
                  </button>
                  {form.beforePhotoUrl && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, beforePhotoUrl: '' })}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <input
                  ref={beforeFileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePhotoUpload('before', e)}
                  className="hidden"
                />
              </div>

              {/* After Photo */}
              <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {form.afterPhotoUrl ? (
                    <img
                      src={form.afterPhotoUrl}
                      alt="After"
                      className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                      <Camera className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800">After / Current Photo</p>
                    <p className="text-[10px] text-slate-400">Completed asset photo</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => afterFileRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-orange-50 hover:text-orange-700 text-xs font-semibold"
                  >
                    {form.afterPhotoUrl ? 'Change' : 'Upload'}
                  </button>
                  {form.afterPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, afterPhotoUrl: '' })}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <input
                  ref={afterFileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePhotoUpload('after', e)}
                  className="hidden"
                />
              </div>
            </div>
          </div>

          {/* Current Status & Custodian */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Current Status *
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as AssetStatus })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
              >
                {ASSET_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Custodian / Caretaker Role
              </label>
              <select
                value={form.custodianRole}
                onChange={(e) => setForm({ ...form, custodianRole: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {ASSET_CUSTODIAN_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Custodian Name
              </label>
              <input
                type="text"
                value={form.custodianName}
                onChange={(e) => setForm({ ...form, custodianName: e.target.value })}
                placeholder="e.g., Ward Member / Pradhan"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Custodian Phone (Optional)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={form.custodianPhone}
                onChange={(e) =>
                  setForm({ ...form, custodianPhone: sanitizePhoneInput(e.target.value) })
                }
                placeholder="10-digit mobile"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* Optional Project Link & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Link to Existing Project (Optional)
              </label>
              <select
                value={form.linkedProjectId}
                onChange={(e) => setForm({ ...form, linkedProjectId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm"
              >
                <option value="">-- Direct Asset Registration --</option>
                {data.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Remarks / Inspection Notes
              </label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Condition, dimensions, serial no., boundary note..."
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
              {editingAsset ? 'Update Asset' : 'Register Asset'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Asset Detail Modal */}
      <Modal
        open={Boolean(detailAsset)}
        onClose={() => setDetailAsset(null)}
        title={detailAsset ? `${detailAsset.assetCode} — ${detailAsset.assetName}` : ''}
        subtitle={detailAsset ? `${detailAsset.assetType} • ${detailAsset.categoryName}` : ''}
        maxWidth="max-w-2xl"
      >
        {detailAsset && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={TYPE_BADGE_TONE[detailAsset.assetType]}>{detailAsset.assetType}</Badge>
                <Badge tone={STATUS_BADGE_TONE[detailAsset.status]}>{detailAsset.status}</Badge>
                <Badge tone="slate">FY {detailAsset.financialYear}</Badge>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailAsset;
                    setDetailAsset(null);
                    openEditModal(target);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit Asset
                </button>
              )}
            </div>

            {detailAsset.customTitle && (
              <p className="text-sm font-semibold text-slate-800">{detailAsset.customTitle}</p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Village &amp; Ward
                </span>
                <span className="font-bold text-slate-800">
                  {detailAsset.village} {detailAsset.ward ? `• ${detailAsset.ward}` : ''}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Funding Source
                </span>
                <span className="font-bold text-slate-800">{detailAsset.fundingSource}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Total Cost
                </span>
                <span className="font-bold text-emerald-700">
                  {formatINR(detailAsset.totalCost)}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Custodian
                </span>
                <span className="font-bold text-slate-800 inline-flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-orange-600" /> {detailAsset.custodianName}
                </span>
                {detailAsset.custodianRole && (
                  <span className="block text-[11px] text-slate-500">
                    {detailAsset.custodianRole}
                    {detailAsset.custodianPhone ? ` • ${detailAsset.custodianPhone}` : ''}
                  </span>
                )}
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Completion Date
                </span>
                <span className="font-semibold text-slate-800">
                  {detailAsset.completionDate ? formatDateIN(detailAsset.completionDate) : '—'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Geo-Location
                </span>
                {detailAsset.latitude && detailAsset.longitude ? (
                  <a
                    href={`https://maps.google.com/?q=${detailAsset.latitude},${detailAsset.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-orange-700 hover:underline"
                  >
                    {detailAsset.latitude}, {detailAsset.longitude}{' '}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <span className="text-slate-400">Not recorded</span>
                )}
              </div>
            </div>

            {(detailAsset.beforePhotoUrl || detailAsset.afterPhotoUrl) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {detailAsset.beforePhotoUrl && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                    <div className="px-3 py-1.5 text-[11px] font-bold text-slate-700 border-b border-slate-200">
                      Before Photo
                    </div>
                    <img
                      src={detailAsset.beforePhotoUrl}
                      alt="Before"
                      className="w-full h-44 object-cover"
                    />
                  </div>
                )}
                {detailAsset.afterPhotoUrl && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                    <div className="px-3 py-1.5 text-[11px] font-bold text-slate-700 border-b border-slate-200">
                      After / Current Photo
                    </div>
                    <img
                      src={detailAsset.afterPhotoUrl}
                      alt="After"
                      className="w-full h-44 object-cover"
                    />
                  </div>
                )}
              </div>
            )}

            {detailAsset.notes && (
              <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-700 border border-slate-200">
                <b>Notes:</b> {detailAsset.notes}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
