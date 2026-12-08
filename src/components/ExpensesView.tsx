import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Edit3,
  Filter,
  IndianRupee,
  List,
  Lock,
  Plus,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import type {
  DigiGramData,
  Expense,
  ExpenseCategory,
  ExpenseItem,
  PaymentMode,
  PaymentStatus,
  Project,
} from '../types';
import { computeDayWiseBreakdown } from '../utils/calculations';
import { formatDateIN, formatINR, generateId, getTodayISO } from '../utils/format';
import {
  sanitizeDecimalInput,
  sanitizeIntegerInput,
  sanitizePhoneInput,
  validatePhone10,
} from '../utils/validation';
import { Badge, Modal } from './ui/Primitives';

interface ExpensesViewProps {
  data: DigiGramData;
  selectedProjectId: string | 'ALL';
  onAddExpense: (exp: Omit<Expense, 'id'>) => void;
  onUpdateExpense: (id: string, patch: Partial<Expense>) => void;
  onDeleteExpense: (id: string) => void;
  onUpdateProject?: (id: string, patch: Partial<Project>) => void;
  openCreateModalSignal: number;
}

const CATEGORIES: ExpenseCategory[] = [
  'Material',
  'Dhulai',
  'Transportation',
  'Machine / Equipment',
  'Contractor / Mistri',
  'Safai Supplies',
  'Misc / Other',
];

const PAYMENT_MODES: PaymentMode[] = [
  'Cash',
  'UPI',
  'Bank Transfer',
  'PFMS',
  'Credit / Udhar',
];

const SUBCATEGORY_SUGGESTIONS: Record<ExpenseCategory, string[]> = {
  Material: ['Hardware & Material Bill', 'Cement (PPC/OPC)', 'Reti (Sand)', 'Gitti (Aggregate)', 'Eent (Bricks)', 'Sariya (TMT)', 'Pipe & Fittings'],
  Dhulai: ['Khacchar Dhulai', 'Headload Dhulai', 'Tractor Trolley Dhulai', 'Silt / Kachra Lifting', 'Loading / Unloading'],
  Transportation: ['Tractor / Hyva Bhada', 'Diesel / Fuel', 'Water Tanker', 'Tempo Freight'],
  'Machine / Equipment': ['Concrete Mixer', 'Vibrator', 'JCB / Earthmover', 'Generator / Pump'],
  'Contractor / Mistri': ['Theka / Job Work', 'Centering / Shuttering', 'Plumbing / Electric'],
  'Safai Supplies': ['Bleaching Powder', 'Chuna / Lime', 'Brooms / Tools', 'Dustbins / Gloves'],
  'Misc / Other': ['Stationery / Print', 'Tea / Refreshment', 'Other Site Expense'],
};

const HARDWARE_ITEM_SUGGESTIONS = [
  'Cement (PPC/OPC)',
  'Sariya (TMT Bar)',
  'Binding Wire',
  'Nails / Keel',
  'PVC Pipe & Fittings',
  'GI Pipe & Elbow',
  'Tasla / Belcha / Fawda',
  'Waterproofing Compound',
  'Paint / Primer / Chuna',
  'Nut Bolts / Hinges / Lock',
];

const ITEM_UNITS = ['Bags', 'Kg', 'Nos', 'Pcs', 'Ft', 'Meter', 'Ltr', 'Box', 'Quintal'];

function createEmptyItem(): ExpenseItem {
  return {
    id: generateId('itm'),
    name: '',
    quantity: 1,
    unit: 'Nos',
    rate: 0,
    amount: 0,
  };
}

const PAY_BADGE: Record<PaymentStatus, 'emerald' | 'amber' | 'rose'> = {
  Paid: 'emerald',
  Partial: 'amber',
  Pending: 'rose',
};

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  data,
  selectedProjectId,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  onUpdateProject,
  openCreateModalSignal,
}) => {
  const [viewMode, setViewMode] = useState<'items' | 'daywise'>('items');
  const [catFilter, setCatFilter] = useState<ExpenseCategory | 'ALL'>('ALL');
  const [payFilter, setPayFilter] = useState<PaymentStatus | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string>('');
  const [itemizedMode, setItemizedMode] = useState(false);
  const [lineItems, setLineItems] = useState<ExpenseItem[]>([createEmptyItem()]);
  const [qtyText, setQtyText] = useState('1');
  const [rateText, setRateText] = useState('');
  const [paidText, setPaidText] = useState('0');
  const [itemDrafts, setItemDrafts] = useState<Record<string, { qty?: string; rate?: string }>>({});
  const [khaccharPromptRate, setKhaccharPromptRate] = useState('');
  const [khaccharPromptUnit, setKhaccharPromptUnit] = useState('Per Chakkar / Trip');

  const defaultProjId =
    selectedProjectId !== 'ALL' ? selectedProjectId : data.projects[0]?.id ?? '';

  const [form, setForm] = useState<Omit<Expense, 'id'>>({
    projectId: defaultProjId,
    date: getTodayISO(),
    category: 'Material',
    subCategory: 'Cement (PPC/OPC)',
    description: '',
    quantity: 1,
    unit: 'Bags',
    rate: 0,
    totalAmount: 0,
    vendorId: '',
    vendorName: '',
    vendorPhone: '',
    billNo: '',
    paymentStatus: 'Pending',
    paidAmount: 0,
    paymentMode: 'Credit / Udhar',
    paidDate: getTodayISO(),
    notes: '',
  });

  // Payment Update quick modal
  const [payModalExp, setPayModalExp] = useState<Expense | null>(null);
  const [payUpdateAmount, setPayUpdateAmount] = useState(0);
  const [payUpdateText, setPayUpdateText] = useState('0');
  const [payUpdateMode, setPayUpdateMode] = useState<PaymentMode>('UPI');
  const [payUpdateDate, setPayUpdateDate] = useState(getTodayISO());

  React.useEffect(() => {
    if (openCreateModalSignal > 0) {
      openNew();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateModalSignal]);

  const openNew = () => {
    const pid = selectedProjectId !== 'ALL' ? selectedProjectId : data.projects[0]?.id ?? '';
    setEditingId(null);
    setFormError('');
    setItemizedMode(false);
    setLineItems([createEmptyItem()]);
    setQtyText('1');
    setRateText('');
    setPaidText('0');
    setItemDrafts({});
    setKhaccharPromptRate('');
    setKhaccharPromptUnit('Per Chakkar / Trip');
    setForm({
      projectId: pid,
      date: getTodayISO(),
      category: 'Material',
      subCategory: 'Cement (PPC/OPC)',
      description: '',
      quantity: 1,
      unit: 'Bags',
      rate: 0,
      totalAmount: 0,
      vendorId: '',
      vendorName: '',
      vendorPhone: '',
      billNo: '',
      paymentStatus: 'Pending',
      paidAmount: 0,
      paymentMode: 'Credit / Udhar',
      paidDate: getTodayISO(),
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (exp: Expense) => {
    setEditingId(exp.id);
    setFormError('');
    const hasItems = Boolean(exp.items && exp.items.length > 0);
    setItemizedMode(hasItems);
    setLineItems(hasItems ? exp.items! : [createEmptyItem()]);
    setQtyText(String(exp.quantity));
    setRateText(exp.rate ? String(exp.rate) : '');
    setPaidText(String(exp.paidAmount));
    setItemDrafts({});
    setForm({
      projectId: exp.projectId,
      date: exp.date,
      category: exp.category,
      subCategory: exp.subCategory,
      description: exp.description,
      quantity: exp.quantity,
      unit: exp.unit,
      rate: exp.rate,
      totalAmount: exp.totalAmount,
      vendorId: exp.vendorId ?? '',
      vendorName: exp.vendorName,
      vendorPhone: exp.vendorPhone,
      billNo: exp.billNo,
      paymentStatus: exp.paymentStatus,
      paidAmount: exp.paidAmount,
      paymentMode: exp.paymentMode,
      paidDate: exp.paidDate,
      notes: exp.notes,
    });
    setModalOpen(true);
  };

  const projectMap = useMemo(
    () => new Map(data.projects.map((p) => [p.id, p])),
    [data.projects]
  );

  const masterVendors = data.vendors ?? [];
  const selectedProjectForForm = projectMap.get(form.projectId);

  const syncLineItemsTotal = (nextItems: ExpenseItem[]) => {
    setLineItems(nextItems);
    const total = nextItems.reduce((sum, it) => sum + it.amount, 0);
    setForm((prev) => ({
      ...prev,
      quantity: nextItems.length,
      unit: 'Items',
      rate: total,
      totalAmount: total,
      paidAmount:
        prev.paymentStatus === 'Paid'
          ? total
          : prev.paymentStatus === 'Pending'
            ? 0
            : Math.min(prev.paidAmount, total),
    }));
  };

  const handleMasterVendorSelect = (vendorId: string) => {
    if (!vendorId) {
      setForm((prev) => ({ ...prev, vendorId: '' }));
      return;
    }
    const vendor = masterVendors.find((v) => v.id === vendorId);
    if (!vendor) return;

    const proj = projectMap.get(form.projectId);
    let nextCat: ExpenseCategory = form.category;
    let nextSub = form.subCategory;
    let nextRate = form.rate;
    let nextUnit = form.unit;
    let nextItemized = itemizedMode;

    if (vendor.vendorType === 'Hardware Wala') {
      nextCat = 'Material';
      nextSub = 'Hardware & Material Bill';
      nextItemized = true;
    } else if (vendor.vendorType === 'Khacchar Dhulai Wala') {
      nextCat = 'Dhulai';
      nextSub = 'Khacchar Dhulai';
      nextItemized = false;
      nextRate = proj?.khaccharRate ?? vendor.defaultRate ?? form.rate;
      nextUnit = proj?.khaccharRateUnit ?? vendor.rateUnit ?? 'Per Chakkar / Trip';
    } else if (vendor.vendorType === 'Transport Wala') {
      nextCat = 'Transportation';
      nextSub = 'Tractor / Hyva Bhada';
      nextItemized = false;
      if (vendor.defaultRate) {
        nextRate = vendor.defaultRate;
        nextUnit = vendor.rateUnit ?? 'Trips';
      }
    }

    const nextTotal = nextItemized
      ? lineItems.reduce((s, it) => s + it.amount, 0)
      : Math.round(form.quantity * nextRate);

    setRateText(nextRate ? String(nextRate) : '');
    setItemizedMode(nextItemized);
    setForm((prev) => ({
      ...prev,
      vendorId: vendor.id,
      vendorName: vendor.businessName ? `${vendor.name} (${vendor.businessName})` : vendor.name,
      vendorPhone: vendor.phone,
      category: nextCat,
      subCategory: nextSub,
      rate: nextRate,
      unit: nextUnit,
      totalAmount: nextTotal,
      paidAmount:
        prev.paymentStatus === 'Paid'
          ? nextTotal
          : prev.paymentStatus === 'Pending'
            ? 0
            : Math.min(prev.paidAmount, nextTotal),
    }));
  };

  const projectScopedExpenses = useMemo(
    () =>
      data.expenses.filter(
        (e) => selectedProjectId === 'ALL' || e.projectId === selectedProjectId
      ),
    [data.expenses, selectedProjectId]
  );

  const categorySummary = useMemo(() => {
    const map: Record<string, number> = { ALL: 0 };
    for (const c of CATEGORIES) map[c] = 0;
    for (const e of projectScopedExpenses) {
      map.ALL += e.totalAmount;
      map[e.category] = (map[e.category] || 0) + e.totalAmount;
    }
    return map;
  }, [projectScopedExpenses]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projectScopedExpenses
      .filter((e) => (catFilter === 'ALL' ? true : e.category === catFilter))
      .filter((e) => (payFilter === 'ALL' ? true : e.paymentStatus === payFilter))
      .filter((e) => (dateFilter ? e.date === dateFilter : true))
      .filter((e) => {
        if (!q) return true;
        return (
          e.description.toLowerCase().includes(q) ||
          e.subCategory.toLowerCase().includes(q) ||
          e.vendorName.toLowerCase().includes(q) ||
          e.billNo.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [projectScopedExpenses, catFilter, payFilter, dateFilter, search]);

  const dayWiseRows = useMemo(
    () => computeDayWiseBreakdown(selectedProjectId, data),
    [selectedProjectId, data]
  );

  const handleQtyOrRateChange = (qty: number, rate: number) => {
    const total = Math.round(qty * rate);
    setForm((prev) => ({
      ...prev,
      quantity: qty,
      rate,
      totalAmount: total,
      paidAmount:
        prev.paymentStatus === 'Paid'
          ? total
          : prev.paymentStatus === 'Pending'
            ? 0
            : Math.min(prev.paidAmount, total),
    }));
  };

  const handlePayStatusChange = (status: PaymentStatus) => {
    const nextPaid =
      status === 'Paid'
        ? form.totalAmount
        : status === 'Pending'
          ? 0
          : form.paidAmount > 0 && form.paidAmount < form.totalAmount
            ? form.paidAmount
            : Math.round(form.totalAmount / 2);
    setPaidText(String(nextPaid));
    setForm((prev) => ({
      ...prev,
      paymentStatus: status,
      paidAmount: nextPaid,
      paymentMode:
        status === 'Pending'
          ? 'Credit / Udhar'
          : prev.paymentMode === 'Credit / Udhar'
            ? 'Cash'
            : prev.paymentMode,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.projectId) {
      setFormError('Please select a project.');
      return;
    }

    const validItems = itemizedMode
      ? lineItems.filter((it) => it.name.trim() && it.quantity > 0)
      : [];

    if (itemizedMode && validItems.length === 0) {
      setFormError('Add at least one item with Name, Quantity & Price.');
      return;
    }

    const autoDescription =
      form.description.trim() ||
      (validItems.length > 0
        ? `Hardware Bill: ${validItems.map((it) => `${it.name} (${it.quantity} ${it.unit})`).join(', ')}`
        : '');

    if (!autoDescription) {
      setFormError('Work / Item Description is required.');
      return;
    }

    const finalTotal = itemizedMode
      ? validItems.reduce((sum, it) => sum + it.amount, 0)
      : form.totalAmount;

    if (!Number.isFinite(finalTotal) || finalTotal <= 0) {
      setFormError('Total Amount must be greater than ₹0.');
      return;
    }
    const phoneErr = validatePhone10(form.vendorPhone, false);
    if (phoneErr) {
      setFormError(`Vendor ${phoneErr}`);
      return;
    }
    setFormError('');

    const normalizedPaid =
      form.paymentStatus === 'Paid'
        ? finalTotal
        : form.paymentStatus === 'Pending'
          ? 0
          : Math.min(finalTotal, Math.max(0, form.paidAmount));

    const payload: Omit<Expense, 'id'> = {
      ...form,
      description: autoDescription,
      totalAmount: finalTotal,
      items: itemizedMode ? validItems : undefined,
      vendorId: form.vendorId || undefined,
      vendorPhone: sanitizePhoneInput(form.vendorPhone),
      paidAmount: normalizedPaid,
      paymentStatus:
        normalizedPaid >= finalTotal && finalTotal > 0
          ? 'Paid'
          : normalizedPaid <= 0
            ? 'Pending'
            : 'Partial',
    };

    if (editingId) {
      onUpdateExpense(editingId, payload);
    } else {
      onAddExpense(payload);
    }
    setModalOpen(false);
  };

  const openQuickPay = (exp: Expense) => {
    const due = Math.max(0, exp.totalAmount - exp.paidAmount);
    setPayModalExp(exp);
    setPayUpdateAmount(due);
    setPayUpdateText(String(due));
    setPayUpdateMode('UPI');
    setPayUpdateDate(getTodayISO());
  };

  const submitQuickPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalExp) return;
    const newPaid = Math.min(payModalExp.totalAmount, payModalExp.paidAmount + Math.max(0, payUpdateAmount));
    const newStatus: PaymentStatus =
      newPaid >= payModalExp.totalAmount ? 'Paid' : newPaid > 0 ? 'Partial' : 'Pending';
    onUpdateExpense(payModalExp.id, {
      paidAmount: newPaid,
      paymentStatus: newStatus,
      paymentMode: payUpdateMode,
      paidDate: payUpdateDate,
    });
    setPayModalExp(null);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Expenses, Material, Dhulai & Day-wise Ledger
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Track Cement, Reti, Gitti, Dhulai, Tractor Bhada, Equipment & daily site costs
          </p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setViewMode('items')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'items' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Bills / Items
            </button>
            <button
              type="button"
              onClick={() => setViewMode('daywise')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'daywise' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" /> Day-wise Khata
            </button>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {viewMode === 'items' && (
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                className={`sm:hidden inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors ${
                  mobileFiltersOpen || search || payFilter !== 'ALL' || dateFilter
                    ? 'bg-orange-50 text-orange-700 border-orange-300'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                <Filter className="w-4 h-4" /> Filter
              </button>
            )}
            <button
              type="button"
              onClick={openNew}
              disabled={data.projects.length === 0}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold text-xs sm:text-sm shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Add Expense
            </button>
          </div>
        </div>
      </div>

      {/* Category Chips with Totals */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCatFilter('ALL')}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors ${
            catFilter === 'ALL'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          All ({formatINR(categorySummary.ALL)})
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatFilter(cat)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors ${
              catFilter === cat
                ? 'bg-orange-600 text-white border-orange-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {cat} ({formatINR(categorySummary[cat] || 0)})
          </button>
        ))}
      </div>

      {viewMode === 'items' ? (
        <>
          {/* Search & Filters (always open on sm+, toggled on mobile) */}
          <div
            className={`bg-white rounded-2xl border border-slate-200 p-3 flex-col sm:flex-row gap-2.5 ${
              mobileFiltersOpen ? 'flex' : 'hidden sm:flex'
            }`}
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item, vendor, cement, dhulai, bill no..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-orange-500 outline-none"
              />
            </div>
            <select
              value={payFilter}
              onChange={(e) => {
                setPayFilter(e.target.value as PaymentStatus | 'ALL');
                setMobileFiltersOpen(false);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-medium"
            >
              <option value="ALL">All Payment Status</option>
              <option value="Paid">Paid Only</option>
              <option value="Partial">Partial Only</option>
              <option value="Pending">Pending / Udhar Only</option>
            </select>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setMobileFiltersOpen(false);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => {
                  setDateFilter('');
                  setMobileFiltersOpen(false);
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700"
              >
                Clear Date
              </button>
            )}
          </div>

          {/* Expense Items List */}
          {filteredExpenses.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
              <Truck className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">No expense entries match</p>
              <p className="text-xs text-slate-500 mt-1">
                Add material, dhulai, transportation or machine expenses to track project cost.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredExpenses.map((exp) => {
                const proj = projectMap.get(exp.projectId);
                const due = Math.max(0, exp.totalAmount - exp.paidAmount);
                return (
                  <div
                    key={exp.id}
                    className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-xs hover:border-slate-300 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-500">
                            {formatDateIN(exp.date)}
                          </span>
                          <Badge tone="sky">{exp.category}</Badge>
                          {exp.subCategory && <Badge tone="slate">{exp.subCategory}</Badge>}
                          <Badge tone={PAY_BADGE[exp.paymentStatus]}>{exp.paymentStatus}</Badge>
                          {selectedProjectId === 'ALL' && proj && (
                            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                              {proj.code}
                            </span>
                          )}
                        </div>

                        <h4 className="text-sm sm:text-base font-bold text-slate-900 mt-1.5">
                          {exp.description}
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {exp.items && exp.items.length > 0 ? (
                            <>
                              <b className="text-slate-700">{exp.items.length} Hardware Items</b> •{' '}
                            </>
                          ) : (
                            <>
                              Qty: <b className="text-slate-700">{exp.quantity} {exp.unit}</b> @{' '}
                              {formatINR(exp.rate)} •{' '}
                            </>
                          )}
                          Vendor: <b className="text-slate-700">{exp.vendorName || 'Local'}</b>
                          {exp.billNo ? ` • Bill #${exp.billNo}` : ''} • Mode: {exp.paymentMode}
                        </p>
                        {exp.items && exp.items.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {exp.items.map((it) => (
                              <span
                                key={it.id}
                                className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200"
                              >
                                {it.name}: {it.quantity} {it.unit} × {formatINR(it.rate)} ={' '}
                                <b>{formatINR(it.amount)}</b>
                              </span>
                            ))}
                          </div>
                        )}
                        {exp.notes && <p className="text-xs text-slate-400 mt-1">{exp.notes}</p>}
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-slate-100">
                        <div className="text-left sm:text-right">
                          <p className="text-base sm:text-lg font-bold text-slate-900">
                            {formatINR(exp.totalAmount)}
                          </p>
                          {due > 0 ? (
                            <p className="text-xs font-semibold text-rose-600">
                              Paid: {formatINR(exp.paidAmount)} • Baaki: {formatINR(due)}
                            </p>
                          ) : (
                            <p className="text-xs font-medium text-emerald-700">Fully Paid</p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {due > 0 && (
                            <button
                              type="button"
                              onClick={() => openQuickPay(exp)}
                              className="inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
                            >
                              <IndianRupee className="w-3.5 h-3.5" /> Pay Due
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(exp)}
                            className="p-2 sm:p-1.5 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-slate-100"
                            title="Edit expense"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteExpense(exp.id)}
                            className="p-2 sm:p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete expense"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Day-wise Khata View (Combines Labor Attendance + Materials + Dhulai + Transport) */
        <div className="space-y-3">
          {dayWiseRows.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
              No day-wise activities recorded yet.
            </div>
          ) : (
            dayWiseRows.map((day) => (
              <div
                key={day.date}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h4 className="text-sm sm:text-base font-bold text-slate-900">
                      {formatDateIN(day.date)}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {day.workersPresent} workers present • {day.expenses.length} material/service bills
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500 uppercase font-semibold">Day Total</p>
                    <p className="text-base sm:text-lg font-bold text-emerald-700">
                      {formatINR(day.totalDayCost)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3 text-xs">
                  <div className="bg-emerald-50/70 rounded-xl p-2.5">
                    <span className="text-slate-500 block">Labor ({day.workersPresent})</span>
                    <span className="font-bold text-slate-900 text-sm">
                      {formatINR(day.laborCost)}
                    </span>
                  </div>
                  <div className="bg-sky-50/70 rounded-xl p-2.5">
                    <span className="text-slate-500 block">Material</span>
                    <span className="font-bold text-slate-900 text-sm">
                      {formatINR(day.materialCost)}
                    </span>
                  </div>
                  <div className="bg-amber-50/70 rounded-xl p-2.5">
                    <span className="text-slate-500 block">Dhulai / Trans</span>
                    <span className="font-bold text-slate-900 text-sm">
                      {formatINR(day.dhulaiTransportCost)}
                    </span>
                  </div>
                  <div className="bg-violet-50/70 rounded-xl p-2.5">
                    <span className="text-slate-500 block">Machine / Other</span>
                    <span className="font-bold text-slate-900 text-sm">
                      {formatINR(day.otherCost)}
                    </span>
                  </div>
                </div>

                {day.expenses.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    {day.expenses.map((ex) => (
                      <div
                        key={ex.id}
                        className="flex items-center justify-between text-xs bg-slate-50 px-3 py-2 rounded-lg"
                      >
                        <span className="text-slate-700 truncate pr-2">
                          <b className="text-slate-900">[{ex.category}]</b> {ex.description} (
                          {ex.quantity} {ex.unit})
                        </span>
                        <span className="font-bold text-slate-900 shrink-0">
                          {formatINR(ex.totalAmount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Add / Edit Expense Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Expense Entry' : 'Add Project Expense / Activity'}
        subtitle="Log Material, Dhulai, Transportation, Machine Rent or Misc cost"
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Project *</label>
              <select
                required
                value={form.projectId}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* Master Vendor Quick Picker */}
          {masterVendors.length > 0 && (
            <div className="bg-orange-50/70 rounded-xl p-3 border border-orange-200">
              <label className="block text-xs font-bold text-orange-900 mb-1">
                Select Vendor from Master (Hardware / Transport / Khacchar)
              </label>
              <select
                value={form.vendorId ?? ''}
                onChange={(e) => handleMasterVendorSelect(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-orange-300 text-sm bg-white font-medium"
              >
                <option value="">-- Manual / One-off Vendor --</option>
                {masterVendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    [{v.vendorType}] {v.name}
                    {v.businessName ? ` (${v.businessName})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => {
                  const cat = e.target.value as ExpenseCategory;
                  const sub = SUBCATEGORY_SUGGESTIONS[cat][0] ?? '';
                  if (cat === 'Dhulai' && selectedProjectForForm?.khaccharRate) {
                    const rate = selectedProjectForForm.khaccharRate;
                    const unit = selectedProjectForForm.khaccharRateUnit || 'Per Chakkar / Trip';
                    const total = Math.round(form.quantity * rate);
                    setRateText(String(rate));
                    setForm({
                      ...form,
                      category: cat,
                      subCategory: sub,
                      rate,
                      unit,
                      totalAmount: total,
                      paidAmount: form.paymentStatus === 'Paid' ? total : form.paidAmount,
                    });
                  } else {
                    setForm({
                      ...form,
                      category: cat,
                      subCategory: sub,
                    });
                  }
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sub-category / Item</label>
              <input
                type="text"
                list="subcat-list"
                value={form.subCategory}
                onChange={(e) => setForm({ ...form, subCategory: e.target.value })}
                placeholder="e.g., Cement, Khacchar Dhulai, Trolley"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <datalist id="subcat-list">
                {SUBCATEGORY_SUGGESTIONS[form.category].map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Project Khacchar Dhulai Rate Helper / Prompt (probes only when Khacchar Dhulai is added & rate is not yet set) */}
          {form.category === 'Dhulai' &&
            (form.subCategory.toLowerCase().includes('khacchar') ||
              masterVendors.find((v) => v.id === form.vendorId)?.vendorType ===
                'Khacchar Dhulai Wala') &&
            selectedProjectForForm &&
            (selectedProjectForForm.khaccharRate ? (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <span className="text-amber-900">
                  Project Khacchar Dhulai Rate:{' '}
                  <b>
                    {formatINR(selectedProjectForForm.khaccharRate)} /{' '}
                    {selectedProjectForForm.khaccharRateUnit || 'Chakkar'}
                  </b>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const r = selectedProjectForForm.khaccharRate!;
                    const u = selectedProjectForForm.khaccharRateUnit || 'Per Chakkar / Trip';
                    setItemizedMode(false);
                    setRateText(String(r));
                    setForm((prev) => ({
                      ...prev,
                      unit: u,
                      rate: r,
                      totalAmount: Math.round(prev.quantity * r),
                      paidAmount:
                        prev.paymentStatus === 'Paid'
                          ? Math.round(prev.quantity * r)
                          : prev.paidAmount,
                    }));
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold shrink-0"
                >
                  Apply Rate
                </button>
              </div>
            ) : onUpdateProject ? (
              <div className="bg-amber-50/90 border border-amber-300 rounded-xl p-3 space-y-2">
                <div className="text-xs font-bold text-amber-950">
                  Khacchar Dhulai Rate is not set for this project — Set rate (₹) now:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={khaccharPromptRate}
                    onChange={(e) => setKhaccharPromptRate(sanitizeIntegerInput(e.target.value))}
                    placeholder="Rate ₹ (e.g. 120)"
                    className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-bold"
                  />
                  <select
                    value={khaccharPromptUnit}
                    onChange={(e) => setKhaccharPromptUnit(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
                  >
                    <option value="Per Chakkar / Trip">Per Chakkar / Trip</option>
                    <option value="Per Bag / Katta">Per Bag / Katta</option>
                    <option value="Per Mule Load">Per Mule Load</option>
                  </select>
                  <button
                    type="button"
                    disabled={!khaccharPromptRate || Number(khaccharPromptRate) <= 0}
                    onClick={() => {
                      const r = Number(khaccharPromptRate);
                      if (!Number.isFinite(r) || r <= 0) return;
                      onUpdateProject(selectedProjectForForm.id, {
                        khaccharRate: r,
                        khaccharRateUnit: khaccharPromptUnit,
                      });
                      setItemizedMode(false);
                      setRateText(String(r));
                      setForm((prev) => ({
                        ...prev,
                        unit: khaccharPromptUnit,
                        rate: r,
                        totalAmount: Math.round(prev.quantity * r),
                        paidAmount:
                          prev.paymentStatus === 'Paid'
                            ? Math.round(prev.quantity * r)
                            : prev.paidAmount,
                      }));
                      setKhaccharPromptRate('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 text-white text-xs font-bold"
                  >
                    Save &amp; Apply Rate
                  </button>
                </div>
              </div>
            ) : null)}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Work / Bill Description {itemizedMode ? '(Optional — auto-filled from items)' : '*'}
              </label>
              <button
                type="button"
                onClick={() => {
                  const next = !itemizedMode;
                  setItemizedMode(next);
                  if (next) {
                    const seed =
                      lineItems.length > 0 && lineItems[0].name
                        ? lineItems
                        : [
                            {
                              id: generateId('itm'),
                              name: form.subCategory || '',
                              quantity: form.quantity || 1,
                              unit: form.unit || 'Nos',
                              rate: form.rate || 0,
                              amount: Math.round((form.quantity || 1) * (form.rate || 0)),
                            },
                          ];
                    syncLineItemsTotal(seed);
                  }
                }}
                className="text-[11px] font-bold text-orange-600 hover:underline"
              >
                {itemizedMode ? 'Switch to Simple Qty × Rate' : '+ Multi-Item Hardware Bill'}
              </button>
            </div>
            <input
              type="text"
              required={!itemizedMode}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder={
                itemizedMode
                  ? 'e.g., Ramesh Hardware Bill (auto-generated if empty)'
                  : 'e.g., 50 Bags UltraTech Cement / 25 Chakkar Khacchar Dhulai'
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          {itemizedMode ? (
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Hardware / Material Line Items (Item, Qty & Price)
                </span>
                <button
                  type="button"
                  onClick={() => syncLineItemsTotal([...lineItems, createEmptyItem()])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
                >
                  <Plus className="w-3 h-3" /> Add Item
                </button>
              </div>

              <datalist id="hardware-items-list">
                {HARDWARE_ITEM_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {lineItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-12 gap-1.5 items-center bg-white p-2 rounded-lg border border-slate-200"
                  >
                    <input
                      type="text"
                      list="hardware-items-list"
                      placeholder={`Item ${idx + 1} (e.g. Cement)`}
                      value={item.name}
                      onChange={(e) => {
                        const next = lineItems.map((row) =>
                          row.id === item.id ? { ...row, name: e.target.value } : row
                        );
                        setLineItems(next);
                      }}
                      className="col-span-12 sm:col-span-4 px-2 py-1.5 rounded border border-slate-300 text-xs"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Qty"
                      value={itemDrafts[item.id]?.qty ?? String(item.quantity)}
                      onChange={(e) => {
                        const clean = sanitizeDecimalInput(e.target.value);
                        setItemDrafts((prev) => ({
                          ...prev,
                          [item.id]: { ...prev[item.id], qty: clean },
                        }));
                        const q = Number(clean) || 0;
                        const next = lineItems.map((row) =>
                          row.id === item.id
                            ? { ...row, quantity: q, amount: Math.round(q * row.rate) }
                            : row
                        );
                        syncLineItemsTotal(next);
                      }}
                      className="col-span-3 sm:col-span-2 px-2 py-1.5 rounded border border-slate-300 text-xs"
                    />
                    <select
                      value={item.unit}
                      onChange={(e) => {
                        const next = lineItems.map((row) =>
                          row.id === item.id ? { ...row, unit: e.target.value } : row
                        );
                        setLineItems(next);
                      }}
                      className="col-span-3 sm:col-span-2 px-1.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                    >
                      {ITEM_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Price ₹"
                      value={itemDrafts[item.id]?.rate ?? (item.rate ? String(item.rate) : '')}
                      onChange={(e) => {
                        const clean = sanitizeDecimalInput(e.target.value);
                        setItemDrafts((prev) => ({
                          ...prev,
                          [item.id]: { ...prev[item.id], rate: clean },
                        }));
                        const r = Number(clean) || 0;
                        const next = lineItems.map((row) =>
                          row.id === item.id
                            ? { ...row, rate: r, amount: Math.round(row.quantity * r) }
                            : row
                        );
                        syncLineItemsTotal(next);
                      }}
                      className="col-span-3 sm:col-span-2 px-2 py-1.5 rounded border border-slate-300 text-xs"
                    />
                    <div className="col-span-2 sm:col-span-1 text-right text-xs font-bold text-slate-900">
                      {formatINR(item.amount)}
                    </div>
                    <button
                      type="button"
                      disabled={lineItems.length <= 1}
                      onClick={() => {
                        const next = lineItems.filter((row) => row.id !== item.id);
                        syncLineItemsTotal(next);
                      }}
                      className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600 disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-between items-center pt-1.5 border-t border-slate-200 text-sm">
                <span className="font-semibold text-slate-600 inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  Total Hardware Bill (Auto):
                </span>
                <span className="font-extrabold text-orange-700 text-base">
                  {formatINR(form.totalAmount)}
                </span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={qtyText}
                  onChange={(e) => {
                    const clean = sanitizeDecimalInput(e.target.value);
                    setQtyText(clean);
                    handleQtyOrRateChange(Number(clean) || 0, form.rate);
                  }}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
                <input
                  type="text"
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  placeholder="Bags / Chakkar / Trips"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Rate (₹)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={rateText}
                  onChange={(e) => {
                    const clean = sanitizeDecimalInput(e.target.value);
                    setRateText(clean);
                    handleQtyOrRateChange(form.quantity, Number(clean) || 0);
                  }}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-700 mb-1">
                  <Lock className="w-3 h-3 text-slate-500" />
                  Total Amount (₹)
                </label>
                <input
                  type="text"
                  readOnly
                  tabIndex={-1}
                  value={form.totalAmount}
                  title="Auto-calculated: Quantity × Rate"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-bold bg-slate-100 text-slate-800 cursor-not-allowed"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Vendor / Supplier / Driver
              </label>
              <input
                type="text"
                value={form.vendorName}
                onChange={(e) => setForm({ ...form, vendorName: e.target.value })}
                placeholder="Vendor name"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Vendor Phone (10 digits)
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={form.vendorPhone}
                onChange={(e) => {
                  setForm({ ...form, vendorPhone: sanitizePhoneInput(e.target.value) });
                  setFormError('');
                }}
                placeholder="10-digit mobile"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bill / Voucher No.</label>
              <input
                type="text"
                value={form.billNo}
                onChange={(e) => setForm({ ...form, billNo: e.target.value })}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-orange-50/50 p-3 rounded-xl border border-orange-200">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Status</label>
              <select
                value={form.paymentStatus}
                onChange={(e) => handlePayStatusChange(e.target.value as PaymentStatus)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white font-semibold"
              >
                <option value="Paid">Paid (Poora Bhugtan)</option>
                <option value="Partial">Partial (Aanshik)</option>
                <option value="Pending">Pending (Udhar / Baaki)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Paid Amount (₹)</label>
              <input
                type="text"
                inputMode="numeric"
                disabled={form.paymentStatus !== 'Partial'}
                value={
                  form.paymentStatus === 'Paid'
                    ? String(form.totalAmount)
                    : form.paymentStatus === 'Pending'
                      ? '0'
                      : paidText
                }
                onChange={(e) => {
                  const clean = sanitizeIntegerInput(e.target.value);
                  setPaidText(clean);
                  setForm({ ...form, paidAmount: Number(clean) || 0 });
                }}
                placeholder="0"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode</label>
              <select
                value={form.paymentMode}
                onChange={(e) => setForm({ ...form, paymentMode: e.target.value as PaymentMode })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks / Notes</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Delivery spot, quality note, etc."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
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
              {editingId ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Pay Due Modal */}
      <Modal
        open={Boolean(payModalExp)}
        onClose={() => setPayModalExp(null)}
        title="Update Expense Payment"
        subtitle={payModalExp ? `${payModalExp.description} (${payModalExp.vendorName || 'Vendor'})` : ''}
      >
        {payModalExp && (
          <form onSubmit={submitQuickPay} className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 flex justify-between text-sm">
              <div>
                <p className="text-xs text-slate-500">Total Bill</p>
                <p className="font-bold">{formatINR(payModalExp.totalAmount)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Already Paid</p>
                <p className="font-bold text-emerald-700">{formatINR(payModalExp.paidAmount)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Balance Due</p>
                <p className="font-bold text-rose-600">
                  {formatINR(Math.max(0, payModalExp.totalAmount - payModalExp.paidAmount))}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Paying Now (₹)
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={payUpdateText}
                onChange={(e) => {
                  const clean = sanitizeIntegerInput(e.target.value);
                  setPayUpdateText(clean);
                  setPayUpdateAmount(Number(clean) || 0);
                }}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-base font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode</label>
                <select
                  value={payUpdateMode}
                  onChange={(e) => setPayUpdateMode(e.target.value as PaymentMode)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {PAYMENT_MODES.filter((m) => m !== 'Credit / Udhar').map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date</label>
                <input
                  type="date"
                  value={payUpdateDate}
                  onChange={(e) => setPayUpdateDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayModalExp(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white"
              >
                Confirm Payment
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
