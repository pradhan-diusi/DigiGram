import React, { useMemo, useState } from 'react';
import {
  Edit3,
  IndianRupee,
  LayoutGrid,
  Phone,
  Plus,
  Search,
  Store,
  Table2,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  type DigiGramData,
  type ManagedListKey,
  type Vendor,
  type VendorType,
} from '../types';
import { formatINR } from '../utils/format';
import { getDropdownOptions, getVillageWardOptions } from '../utils/lists';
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

interface VendorsMasterSectionProps {
  data: DigiGramData;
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

const VENDOR_BADGE_TONE: Record<VendorType, 'indigo' | 'sky' | 'amber' | 'slate'> = {
  'Hardware Wala': 'indigo',
  'Transport Wala': 'sky',
  'Khacchar Dhulai Wala': 'amber',
  Other: 'slate',
};

const RATE_UNITS = ['Per Chakkar / Trip', 'Per Bag / Katta', 'Per Tractor', 'Per Day', 'Lumpsum'];

export const VendorsMasterSection: React.FC<VendorsMasterSectionProps> = ({
  data,
  onAddVendor,
  onUpdateVendor,
  onDeleteVendor,
  onAddCustomVillage,
  onAddCustomVillageWard,
  onAddCustomBank,
  onSaveManagedList,
  onSaveVillageWardsList,
}) => {
  const vendors = data.vendors ?? [];
  const [typeFilter, setTypeFilter] = useState<VendorType | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState<Omit<Vendor, 'id'>>({
    name: '',
    vendorType: 'Hardware Wala',
    businessName: '',
    phone: '',
    village: '',
    ward: '',
    villageOrWard: '',
    upiOrBank: '',
    bankName: '',
    bankAccountNumber: '',
    ifscCode: '',
    defaultRate: undefined,
    rateUnit: 'Per Chakkar / Trip',
    notes: '',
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

  const availableVendorTypes = useMemo(() => getDropdownOptions(data, 'vendorTypes'), [data]);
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

  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: vendors.length };
    for (const t of availableVendorTypes) counts[t] = 0;
    for (const v of vendors) {
      counts[v.vendorType] = (counts[v.vendorType] || 0) + 1;
    }
    return counts;
  }, [vendors, availableVendorTypes]);

  const vendorStatsMap = useMemo(() => {
    const map = new Map<string, { billed: number; paid: number; due: number; bills: number }>();
    for (const v of vendors) {
      const nameLow = v.name.trim().toLowerCase();
      const bizLow = (v.businessName ?? '').trim().toLowerCase();
      let billed = 0;
      let paid = 0;
      let bills = 0;
      for (const e of data.expenses) {
        const expNameLow = e.vendorName.trim().toLowerCase();
        const match =
          e.vendorId === v.id ||
          (expNameLow && (expNameLow === nameLow || (bizLow && expNameLow === bizLow)));
        if (match) {
          billed += e.totalAmount;
          paid += e.paidAmount;
          bills += 1;
        }
      }
      map.set(v.id, { billed, paid, due: Math.max(0, billed - paid), bills });
    }
    return map;
  }, [vendors, data.expenses]);

  const filteredVendors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors
      .filter((v) => (typeFilter === 'ALL' ? true : v.vendorType === typeFilter))
      .filter((v) => {
        if (!q) return true;
        return (
          v.name.toLowerCase().includes(q) ||
          (v.businessName ?? '').toLowerCase().includes(q) ||
          v.vendorType.toLowerCase().includes(q) ||
          v.phone.toLowerCase().includes(q) ||
          v.villageOrWard.toLowerCase().includes(q)
        );
      });
  }, [vendors, typeFilter, search]);

  const totals = useMemo(() => {
    let billed = 0;
    let due = 0;
    vendorStatsMap.forEach((s) => {
      billed += s.billed;
      due += s.due;
    });
    return {
      totalVendors: vendors.length,
      khaccharCount: typeCounts['Khacchar Dhulai Wala'] || 0,
      billed,
      due,
    };
  }, [vendors.length, typeCounts, vendorStatsMap]);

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
      vendorType: 'Hardware Wala',
      businessName: '',
      phone: '',
      village: '',
      ward: '',
      villageOrWard: '',
      upiOrBank: '',
      bankName: '',
      bankAccountNumber: '',
      ifscCode: '',
      defaultRate: undefined,
      rateUnit: 'Per Chakkar / Trip',
      notes: '',
      active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (v: Vendor) => {
    setEditingId(v.id);
    setFormError('');
    setAddingCustomVillage(false);
    setCustomVillageInput('');
    setAddingCustomWard(false);
    setCustomWardInput('');
    setAddingCustomBank(false);
    setCustomBankInput('');
    setForm({
      name: v.name,
      vendorType: v.vendorType,
      businessName: v.businessName ?? '',
      phone: v.phone,
      village: v.village ?? '',
      ward: v.ward ?? '',
      villageOrWard: v.villageOrWard,
      upiOrBank: v.upiOrBank,
      bankName: v.bankName ?? '',
      bankAccountNumber: v.bankAccountNumber ?? '',
      ifscCode: v.ifscCode ?? '',
      defaultRate: v.defaultRate,
      rateUnit: v.rateUnit ?? 'Per Chakkar / Trip',
      notes: v.notes ?? '',
      active: v.active,
    });
    setModalOpen(true);
  };

  const handleVillageChange = (village: string) => {
    const wards = getVillageWardOptions(data, village);
    const nextWard = wards.length === 1 ? wards[0] : wards.includes(form.ward ?? '') ? form.ward ?? '' : '';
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Vendor / Owner Name is required.');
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
      if (finalVillage) onAddCustomVillageWard(finalVillage, finalWard);
    }
    let finalBank = (form.bankName ?? '').trim();
    if (addingCustomBank && customBankInput.trim()) {
      finalBank = customBankInput.trim();
      onAddCustomBank(finalBank);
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

    const payload: Omit<Vendor, 'id'> = {
      ...form,
      name: form.name.trim(),
      businessName: (form.businessName ?? '').trim(),
      phone: sanitizePhoneInput(form.phone),
      village: finalVillage,
      ward: finalWard,
      villageOrWard: combinedLocation,
      bankName: finalBank,
      bankAccountNumber: cleanAcc,
      ifscCode: cleanIfsc,
      defaultRate: form.defaultRate && form.defaultRate > 0 ? form.defaultRate : undefined,
    };

    if (editingId) {
      onUpdateVendor(editingId, payload);
    } else {
      onAddVendor(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900">
            Vendors Master ({vendors.length})
          </h3>
          <p className="text-xs text-slate-500">
            Manage Hardware Wala, Transport Wala & Khacchar Dhulai Wala in one directory
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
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
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Add Vendor
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Total Vendors"
          value={String(totals.totalVendors)}
          sub={`Hardware: ${typeCounts['Hardware Wala'] || 0}`}
          icon={<Store className="w-5 h-5" />}
          tone="sky"
        />
        <StatCard
          label="Khacchar / Transport"
          value={`${totals.khaccharCount} / ${typeCounts['Transport Wala'] || 0}`}
          sub="Dhulai & Bhada partners"
          icon={<Truck className="w-5 h-5" />}
          tone="amber"
        />
        <StatCard
          label="Total Vendor Billed"
          value={formatINR(totals.billed)}
          sub="Across all projects"
          icon={<IndianRupee className="w-5 h-5" />}
          tone="slate"
        />
        <StatCard
          label="Pending Vendor Baaki"
          value={formatINR(totals.due)}
          sub="Unpaid / Partial bills"
          icon={<IndianRupee className="w-5 h-5" />}
          tone={totals.due > 0 ? 'rose' : 'emerald'}
        />
      </div>

      {/* Filter Pills + Search */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setTypeFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap ${
              typeFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            All Vendors ({typeCounts.ALL})
          </button>
          {availableVendorTypes.map((vt) => (
            <button
              key={vt}
              type="button"
              onClick={() => setTypeFilter(vt)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap ${
                typeFilter === vt
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {vt} ({typeCounts[vt] || 0})
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendor by name, shop, phone, type or village..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:ring-2 focus:ring-orange-500 outline-none"
          />
        </div>
      </div>

      {/* Vendors Table or Cards */}
      {filteredVendors.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <Store className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No vendors added yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Add Hardware Wala, Transport Wala, or Khacchar Dhulai Wala to quickly select them when adding project expenses.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Add First Vendor
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-orange-50/70 border-b border-orange-100 text-slate-700">
                  <th className="py-3 px-3 font-bold">#</th>
                  <th className="py-3 px-3 font-bold">Vendor / Shop</th>
                  <th className="py-3 px-3 font-bold">Type</th>
                  <th className="py-3 px-3 font-bold">Phone / Location</th>
                  <th className="py-3 px-3 font-bold">Bank / UPI</th>
                  <th className="py-3 px-3 font-bold text-right">Default Rate</th>
                  <th className="py-3 px-3 font-bold text-right">Billed</th>
                  <th className="py-3 px-3 font-bold text-right">Baaki</th>
                  <th className="py-3 px-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredVendors.map((v, idx) => {
                  const st = vendorStatsMap.get(v.id) ?? { billed: 0, paid: 0, due: 0, bills: 0 };
                  return (
                    <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 text-slate-400 font-semibold">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{v.name}</div>
                        {v.businessName && (
                          <div className="text-[11px] text-slate-500">{v.businessName}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge tone={VENDOR_BADGE_TONE[v.vendorType]}>{v.vendorType}</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">
                        <div>{v.phone || '—'}</div>
                        <div className="text-[11px] text-slate-400">{v.villageOrWard || '—'}</div>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">
                        {v.bankName || v.bankAccountNumber ? (
                          <div>
                            <div className="font-semibold text-slate-700 truncate max-w-[140px]">
                              {v.bankName || 'Bank'}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              {v.bankAccountNumber || '—'}
                              {v.ifscCode ? ` • ${v.ifscCode}` : ''}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">{v.upiOrBank || '—'}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right text-xs">
                        {v.defaultRate ? (
                          <span className="font-bold text-slate-800">
                            {formatINR(v.defaultRate)}
                            <span className="block text-[10px] font-normal text-slate-400">
                              {v.rateUnit}
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold">
                        {formatINR(st.billed)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold ${
                          st.due > 0 ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(st.due)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(v)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                            title="Edit vendor"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteVendor(v.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete vendor"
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
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {filteredVendors.map((v) => {
            const st = vendorStatsMap.get(v.id) ?? { billed: 0, paid: 0, due: 0, bills: 0 };
            return (
              <div
                key={v.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="font-bold text-slate-900 text-base">{v.name}</h4>
                      <Badge tone={VENDOR_BADGE_TONE[v.vendorType]}>{v.vendorType}</Badge>
                    </div>
                    {v.businessName && (
                      <p className="text-xs font-medium text-slate-600 mt-0.5">{v.businessName}</p>
                    )}
                    <p className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3">
                      {v.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3" /> {v.phone}
                        </span>
                      )}
                      {v.villageOrWard && <span>{v.villageOrWard}</span>}
                      {v.defaultRate && (
                        <span>
                          Rate: <b>{formatINR(v.defaultRate)}</b> ({v.rateUnit})
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteVendor(v.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="Delete vendor"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-xl p-2.5 text-center border border-slate-100">
                  <div>
                    <span className="text-[11px] text-slate-500 block">Bills ({st.bills})</span>
                    <span className="text-xs sm:text-sm font-bold text-slate-900">
                      {formatINR(st.billed)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Paid</span>
                    <span className="text-xs sm:text-sm font-bold text-emerald-700">
                      {formatINR(st.paid)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Baaki</span>
                    <span
                      className={`text-xs sm:text-sm font-bold ${
                        st.due > 0 ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {formatINR(st.due)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Vendor Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Vendor' : 'Add Vendor to Master'}
        subtitle="Add Hardware Wala, Transport Wala, or Khacchar Dhulai Wala"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Vendor / Owner Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => {
                  setForm({ ...form, name: e.target.value });
                  setFormError('');
                }}
                placeholder="e.g., Ramesh Hardware / Mohan Khacchar"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Vendor Category *
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setListEditor({
                      kind: 'list',
                      key: 'vendorTypes',
                      title: 'Vendor Categories',
                    })
                  }
                  className="text-[11px] font-semibold text-slate-500 hover:text-orange-600"
                >
                  Edit
                </button>
              </div>
              <select
                value={form.vendorType}
                onChange={(e) => setForm({ ...form, vendorType: e.target.value as VendorType })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {availableVendorTypes.map((vt) => (
                  <option key={vt} value={vt}>
                    {vt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Shop / Business Name (Optional)
              </label>
              <input
                type="text"
                value={form.businessName ?? ''}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                placeholder="e.g., Balaji Hardware Store"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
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

          {/* Village & Dependent Ward */}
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
                      handleVillageChange(e.target.value);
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

          {/* Default Rate (useful for Khacchar / Transport) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Rate (₹) (Optional)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={form.defaultRate ?? ''}
                onChange={(e) => {
                  const clean = sanitizeIntegerInput(e.target.value);
                  setForm({
                    ...form,
                    defaultRate: clean === '' ? undefined : Number(clean),
                  });
                }}
                placeholder="e.g. 120 for Khacchar / 1500 for Trip"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Rate Unit</label>
              <select
                value={form.rateUnit ?? 'Per Chakkar / Trip'}
                onChange={(e) => setForm({ ...form, rateUnit: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {RATE_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Bank Details */}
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
                  placeholder="Optional"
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
              {editingId ? 'Save Vendor' : 'Add Vendor'}
            </button>
          </div>
        </form>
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
              vendorType:
                listEditor.key === 'vendorTypes'
                  ? renameMap.get(prev.vendorType) ?? prev.vendorType
                  : prev.vendorType,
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
    </div>
  );
};
