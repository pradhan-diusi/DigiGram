import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FolderPlus,
  IndianRupee,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DigiGramData, WorkPlanItem, WorkPlanProgram } from '../types';
import { formatINR } from '../utils/format';
import {
  downloadWorkPlanTemplate,
  parseWorkPlanFile,
  type ParsedWorkPlanRow,
} from '../utils/workPlanImport';
import { Badge, Modal, StatCard } from './ui/Primitives';

interface WorkPlanViewProps {
  data: DigiGramData;
  onImportWorkPlan: (
    items: Array<Omit<WorkPlanItem, 'id' | 'createdAt'>>,
    mode: 'upsert' | 'replaceScope',
    program: WorkPlanProgram,
    planningYearScope?: string
  ) => WorkPlanItem[];
  onDeleteWorkPlanItem: (id: string) => void;
  onClearWorkPlanScope: (program: WorkPlanProgram, planningYear?: string) => void;
  onStartProjectFromActivity: (activity: WorkPlanItem) => void;
}

const DEFAULT_PLANNING_YEARS = ['2024-2025', '2025-2026', '2026-2027', '2027-2028'];

export const WorkPlanView: React.FC<WorkPlanViewProps> = ({
  data,
  onImportWorkPlan,
  onDeleteWorkPlanItem,
  onClearWorkPlanScope,
  onStartProjectFromActivity,
}) => {
  const workPlans = data.workPlans ?? [];

  const [program, setProgram] = useState<WorkPlanProgram>('Finance Commission');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [schemeFilter, setSchemeFilter] = useState<string>('ALL');
  const [themeFilter, setThemeFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadYear, setUploadYear] = useState('2026-2027');
  const [uploadMode, setUploadMode] = useState<'upsert' | 'replaceScope'>('upsert');
  const [fileName, setFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedWorkPlanRow[]>([]);
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [parseError, setParseError] = useState('');
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const availableYears = useMemo(() => {
    const set = new Set<string>(DEFAULT_PLANNING_YEARS);
    for (const wp of workPlans) {
      if (wp.planningYear.trim()) set.add(wp.planningYear.trim());
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [workPlans]);

  const programItems = useMemo(
    () => workPlans.filter((w) => w.program === program),
    [workPlans, program]
  );

  const yearScoped = useMemo(
    () =>
      yearFilter === 'ALL'
        ? programItems
        : programItems.filter((w) => w.planningYear === yearFilter),
    [programItems, yearFilter]
  );

  const schemeOptions = useMemo(() => {
    const set = new Set<string>();
    for (const w of yearScoped) {
      if (w.schemeName.trim()) set.add(w.schemeName.trim());
    }
    return Array.from(set);
  }, [yearScoped]);

  const themeOptions = useMemo(() => {
    const base =
      schemeFilter === 'ALL'
        ? yearScoped
        : yearScoped.filter((w) => w.schemeName === schemeFilter);
    const set = new Set<string>();
    for (const w of base) {
      if (w.themeName.trim()) set.add(w.themeName.trim());
    }
    return Array.from(set);
  }, [yearScoped, schemeFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return yearScoped
      .filter((w) => (schemeFilter === 'ALL' ? true : w.schemeName === schemeFilter))
      .filter((w) => (themeFilter === 'ALL' ? true : w.themeName === themeFilter))
      .filter((w) => {
        if (!q) return true;
        return (
          w.activityCode.toLowerCase().includes(q) ||
          w.activityName.toLowerCase().includes(q) ||
          w.activityDescription.toLowerCase().includes(q) ||
          w.village.toLowerCase().includes(q) ||
          w.ward.toLowerCase().includes(q) ||
          w.sector.toLowerCase().includes(q) ||
          w.themeName.toLowerCase().includes(q)
        );
      });
  }, [yearScoped, schemeFilter, themeFilter, search]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, w) => {
        acc.estimated += w.estimatedCost;
        acc.allotted += w.allottedFund;
        acc.sc += w.scFund;
        acc.st += w.stFund;
        return acc;
      },
      { estimated: 0, allotted: 0, sc: 0, st: 0 }
    );
  }, [filtered]);

  const projectByPlanId = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of data.projects) {
      if (p.workPlanId) map.set(p.workPlanId, p.code);
    }
    return map;
  }, [data.projects]);

  const projectByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of data.projects) {
      map.set(p.code.trim().toLowerCase(), p.code);
    }
    return map;
  }, [data.projects]);

  const resetUploadModal = () => {
    setFileName('');
    setParsedRows([]);
    setSelectedRows(new Set());
    setParseError('');
    setLoading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const openUploadModal = () => {
    resetUploadModal();
    setUploadYear(yearFilter !== 'ALL' ? yearFilter : '2026-2027');
    setUploadOpen(true);
  };

  const handleFileProcess = async (file: File) => {
    setParseError('');
    setLoading(true);
    setFileName(file.name);
    try {
      const rows = await parseWorkPlanFile(file, program, uploadYear);
      if (rows.length === 0) {
        setParseError('Excel/CSV file mein koi valid work plan row nahi mili.');
        setParsedRows([]);
        setSelectedRows(new Set());
      } else {
        setParsedRows(rows);
        setSelectedRows(new Set(rows.filter((r) => r.valid).map((r) => r.rowNumber)));
      }
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Excel/CSV read karne mein error aaya.'
      );
      setParsedRows([]);
      setSelectedRows(new Set());
    } finally {
      setLoading(false);
    }
  };

  const chosenValidRows = useMemo(
    () => parsedRows.filter((r) => r.valid && selectedRows.has(r.rowNumber)),
    [parsedRows, selectedRows]
  );

  const validCount = useMemo(() => parsedRows.filter((r) => r.valid).length, [parsedRows]);
  const invalidCount = parsedRows.length - validCount;

  const handleConfirmUpload = () => {
    if (chosenValidRows.length === 0) return;
    onImportWorkPlan(
      chosenValidRows.map((r) => r.item),
      uploadMode,
      program,
      uploadMode === 'replaceScope' ? uploadYear : undefined
    );
    setUploadOpen(false);
    resetUploadModal();
  };

  const fcCount = workPlans.filter((w) => w.program === 'Finance Commission').length;
  const vbCount = workPlans.filter((w) => w.program === 'VB-GRAM-G').length;

  return (
    <div className="space-y-4">
      {/* Program Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="inline-flex rounded-xl bg-slate-100 p-1 flex-wrap gap-1">
          <button
            type="button"
            onClick={() => {
              setProgram('Finance Commission');
              setSchemeFilter('ALL');
              setThemeFilter('ALL');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
              program === 'Finance Commission'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            SFC / XV / XVI Finance Commission ({fcCount})
          </button>
          <button
            type="button"
            onClick={() => {
              setProgram('VB-GRAM-G');
              setSchemeFilter('ALL');
              setThemeFilter('ALL');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
              program === 'VB-GRAM-G'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            VB-GRAM-G Work Plan ({vbCount})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadWorkPlanTemplate(
                program,
                yearFilter !== 'ALL' ? yearFilter : '2026-2027',
                'xlsx'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs"
          >
            <Download className="w-3.5 h-3.5" /> Excel Template
          </button>
          <button
            type="button"
            onClick={openUploadModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold shadow-xs"
          >
            <Upload className="w-3.5 h-3.5" /> Upload Work Plan
          </button>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            {program === 'VB-GRAM-G'
              ? 'VB-GRAM-G Year-wise Work Plan'
              : 'State Finance / XV / XVI Finance Commission Work Plan'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Upload annual work plan via Excel/CSV; uploaded activities directly populate the Projects screen picker.
          </p>
        </div>
        {filtered.length > 0 && (
          <button
            type="button"
            onClick={() => onClearWorkPlanScope(program, yearFilter)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold self-start sm:self-center"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear {yearFilter === 'ALL' ? 'Program' : yearFilter}
          </button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Planned Activities"
          value={String(filtered.length)}
          sub={yearFilter === 'ALL' ? 'All planning years' : `Year: ${yearFilter}`}
          icon={<ClipboardList className="w-5 h-5" />}
          tone="sky"
        />
        <StatCard
          label="Estimated Cost"
          value={formatINR(totals.estimated)}
          sub="Total sanctioned estimate"
          icon={<IndianRupee className="w-5 h-5" />}
          tone="slate"
        />
        <StatCard
          label="Alloted Fund"
          value={formatINR(totals.allotted)}
          sub="Available allocation"
          icon={<IndianRupee className="w-5 h-5" />}
          tone="emerald"
        />
        <StatCard
          label="SC / ST Fund"
          value={formatINR(totals.sc + totals.st)}
          sub={`SC: ${formatINR(totals.sc)} • ST: ${formatINR(totals.st)}`}
          icon={<IndianRupee className="w-5 h-5" />}
          tone="amber"
        />
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
            Planning Year
          </label>
          <select
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value);
              setSchemeFilter('ALL');
              setThemeFilter('ALL');
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white font-semibold"
          >
            <option value="ALL">All Years ({programItems.length})</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
            Scheme Name
          </label>
          <select
            value={schemeFilter}
            onChange={(e) => {
              setSchemeFilter(e.target.value);
              setThemeFilter('ALL');
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white font-semibold"
          >
            <option value="ALL">All Schemes ({schemeOptions.length})</option>
            {schemeOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
            Theme Name
          </label>
          <select
            value={themeFilter}
            onChange={(e) => setThemeFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white font-semibold"
          >
            <option value="ALL">All Themes ({themeOptions.length})</option>
            {themeOptions.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
            Search Activity
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Code, name, village, sector..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
            />
          </div>
        </div>
      </div>

      {/* Work Plan Table */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
          <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            No {program} work plan entries found
          </p>
          <p className="text-xs text-slate-500">
            Excel Template download karke Gram Sabha work plan upload karein — uske baad Projects tab mein directly select kar sakenge.
          </p>
          <div className="pt-2 flex justify-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadWorkPlanTemplate(
                  program,
                  yearFilter !== 'ALL' ? yearFilter : '2026-2027',
                  'xlsx'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" /> Download Excel Template
            </button>
            <button
              type="button"
              onClick={openUploadModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
            >
              <Upload className="w-3.5 h-3.5" /> Upload Excel / CSV
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            {program === 'VB-GRAM-G' ? (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-orange-50/70 border-b border-orange-100 text-slate-700 whitespace-nowrap">
                    <th className="py-2.5 px-3 font-bold">Year</th>
                    <th className="py-2.5 px-3 font-bold">SN</th>
                    <th className="py-2.5 px-3 font-bold">Gram Panchayat</th>
                    <th className="py-2.5 px-3 font-bold">Category of Works</th>
                    <th className="py-2.5 px-3 font-bold">Type of Work</th>
                    <th className="py-2.5 px-3 font-bold">Work Village</th>
                    <th className="py-2.5 px-3 font-bold">Benificiery</th>
                    <th className="py-2.5 px-3 font-bold text-right">Total Approved Cost</th>
                    <th className="py-2.5 px-3 font-bold">Executing Agency</th>
                    <th className="py-2.5 px-3 font-bold text-right">Project Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((item, idx) => {
                    const linkedCode =
                      projectByPlanId.get(item.id) ??
                      projectByCode.get(item.activityCode.trim().toLowerCase());
                    const worksiteDisplay =
                      item.activityDescription?.replace(/^Worksite:\s*/i, '') ||
                      `${item.village || '—'}${item.ward ? ` • ${item.ward}` : ''}`;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                          {item.planningYear}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-orange-700 whitespace-nowrap">
                          {item.serialNo || idx + 1}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {item.gramSabha}
                        </td>
                        <td className="py-2.5 px-3 min-w-[160px] max-w-[220px]">
                          <Badge tone="indigo">{item.themeName || item.sector || '—'}</Badge>
                        </td>
                        <td className="py-2.5 px-3 min-w-[210px] max-w-[280px]">
                          <div className="font-bold text-slate-900">
                            {item.activityName || item.activityType || item.sector}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {item.activityCode}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-800">{worksiteDisplay}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 min-w-[140px]">
                          {item.beneficiary || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                          {formatINR(item.estimatedCost || item.allottedFund)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {item.implementingAgency || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {linkedCode ? (
                              <Badge tone="emerald">Started ({linkedCode})</Badge>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onStartProjectFromActivity(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-semibold"
                              >
                                <FolderPlus className="w-3 h-3" /> Start Project
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteWorkPlanItem(item.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="Delete activity"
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
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-orange-50/70 border-b border-orange-100 text-slate-700 whitespace-nowrap">
                    <th className="py-2.5 px-3 font-bold">Year</th>
                    <th className="py-2.5 px-3 font-bold">Gram Sabha</th>
                    <th className="py-2.5 px-3 font-bold">Activity Code</th>
                    <th className="py-2.5 px-3 font-bold">Activity Name &amp; Description</th>
                    <th className="py-2.5 px-3 font-bold">Theme &amp; Sector</th>
                    <th className="py-2.5 px-3 font-bold">Location (Village / Ward)</th>
                    <th className="py-2.5 px-3 font-bold">Scheme &amp; Type</th>
                    <th className="py-2.5 px-3 font-bold text-right">Estimated Cost</th>
                    <th className="py-2.5 px-3 font-bold text-right">Alloted Fund</th>
                    <th className="py-2.5 px-3 font-bold text-right">SC / ST Fund</th>
                    <th className="py-2.5 px-3 font-bold text-right">Project Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((item) => {
                    const linkedCode =
                      projectByPlanId.get(item.id) ??
                      projectByCode.get(item.activityCode.trim().toLowerCase());
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                          {item.planningYear}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {item.gramSabha}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-orange-700 whitespace-nowrap">
                          {item.activityCode}
                        </td>
                        <td className="py-2.5 px-3 min-w-[220px] max-w-[280px]">
                          <div className="font-bold text-slate-900">{item.activityName}</div>
                          {item.activityDescription && (
                            <div className="text-[11px] text-slate-500 line-clamp-2">
                              {item.activityDescription}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 min-w-[160px] max-w-[220px]">
                          <div className="font-semibold text-slate-800">{item.themeName}</div>
                          {item.sector && (
                            <div className="text-[11px] text-slate-500">{item.sector}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-800">{item.village || '—'}</div>
                          <div className="text-[11px] text-slate-500">{item.ward || '—'}</div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <Badge tone="indigo">{item.schemeName}</Badge>
                          {item.activityType && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {item.activityType}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                          {formatINR(item.estimatedCost)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-emerald-700 whitespace-nowrap">
                          {formatINR(item.allottedFund)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[11px] text-slate-600 whitespace-nowrap">
                          <div>SC: {formatINR(item.scFund)}</div>
                          <div>ST: {formatINR(item.stFund)}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {linkedCode ? (
                              <Badge tone="emerald">Started ({linkedCode})</Badge>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onStartProjectFromActivity(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-semibold"
                              >
                                <FolderPlus className="w-3 h-3" /> Start Project
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteWorkPlanItem(item.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="Delete activity"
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
            )}
          </div>
        </div>
      )}

      {/* Upload Work Plan Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => {
          setUploadOpen(false);
          resetUploadModal();
        }}
        title={`Upload Work Plan — ${
          program === 'VB-GRAM-G' ? 'VB-GRAM-G' : 'SFC / XV / XVI Finance Commission'
        }`}
        subtitle="Excel (.xlsx / .xls) ya CSV template upload karein"
        maxWidth="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Planning Year (if blank in sheet)
              </label>
              <select
                value={uploadYear}
                onChange={(e) => setUploadYear(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white font-semibold"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Upload Mode
              </label>
              <select
                value={uploadMode}
                onChange={(e) => setUploadMode(e.target.value as 'upsert' | 'replaceScope')}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white font-semibold"
              >
                <option value="upsert">Add / Update by Activity Code</option>
                <option value="replaceScope">Replace {uploadYear} Plan Completely</option>
              </select>
            </div>
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => downloadWorkPlanTemplate(program, uploadYear, 'xlsx')}
                className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Excel Template
              </button>
              <button
                type="button"
                onClick={() => downloadWorkPlanTemplate(program, uploadYear, 'csv')}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
              >
                CSV
              </button>
            </div>
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFileProcess(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-orange-300 hover:border-orange-500 bg-orange-50/40 hover:bg-orange-50/70 rounded-2xl p-6 text-center cursor-pointer transition-colors"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileProcess(file);
              }}
              className="hidden"
            />
            <FileSpreadsheet className="w-9 h-9 text-orange-600 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-800">
              {loading
                ? 'Parsing Work Plan...'
                : fileName
                  ? `Selected: ${fileName}`
                  : 'Click ya Drag & Drop karein (.xlsx, .xls, .csv)'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {program === 'VB-GRAM-G'
                ? 'Columns: SN, Gram Panchayat, Category of Works, Type of Work, Work Village, Benificiery, Total Approved Cost, Executing Agency'
                : 'Columns: Gram Sabha, Planning Year, Theme Name, Activity Code, Activity Name, Description, Sector, Village, Ward No., Activity Type, Scheme Name, Estimated Cost, Alloted Fund, SC Fund, ST Fund'}
            </p>
          </div>

          {parseError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {parsedRows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge tone="slate">Total: {parsedRows.length}</Badge>
                  <Badge tone="emerald">Valid: {validCount}</Badge>
                  {invalidCount > 0 && <Badge tone="rose">Invalid: {invalidCount}</Badge>}
                </div>
                <button
                  type="button"
                  onClick={resetUploadModal}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 underline"
                >
                  Clear File
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
                    <tr>
                      <th className="py-2 px-2.5 w-8"></th>
                      <th className="py-2 px-2.5 font-bold">Year</th>
                      <th className="py-2 px-2.5 font-bold">Code</th>
                      <th className="py-2 px-2.5 font-bold">Activity &amp; Theme</th>
                      <th className="py-2 px-2.5 font-bold">Scheme</th>
                      <th className="py-2 px-2.5 font-bold">Village / Ward</th>
                      <th className="py-2 px-2.5 font-bold text-right">Estimate</th>
                      <th className="py-2 px-2.5 font-bold text-right">Alloted</th>
                      <th className="py-2 px-2.5 font-bold">Check</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.map((r) => (
                      <tr
                        key={r.rowNumber}
                        className={r.valid ? 'bg-white' : 'bg-rose-50/50 text-rose-900'}
                      >
                        <td className="py-2 px-2.5">
                          {r.valid ? (
                            <input
                              type="checkbox"
                              checked={selectedRows.has(r.rowNumber)}
                              onChange={() => {
                                setSelectedRows((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(r.rowNumber)) next.delete(r.rowNumber);
                                  else next.add(r.rowNumber);
                                  return next;
                                });
                              }}
                              className="rounded accent-orange-600"
                            />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                          )}
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">{r.item.planningYear}</td>
                        <td className="py-2 px-2.5 font-mono text-[11px]">{r.item.activityCode}</td>
                        <td className="py-2 px-2.5">
                          <div className="font-semibold text-slate-900 max-w-[190px] truncate">
                            {r.item.activityName || '—'}
                          </div>
                          <div className="text-[11px] text-slate-500 max-w-[190px] truncate">
                            {r.item.themeName}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-[11px]">{r.item.schemeName}</td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          {r.item.village || '—'} {r.item.ward ? `• ${r.item.ward}` : ''}
                        </td>
                        <td className="py-2 px-2.5 text-right font-semibold">
                          {formatINR(r.item.estimatedCost)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-bold text-emerald-700">
                          {formatINR(r.item.allottedFund)}
                        </td>
                        <td className="py-2 px-2.5">
                          {r.valid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-rose-700">
                              {r.errors.join(', ')}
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
              onClick={() => {
                setUploadOpen(false);
                resetUploadModal();
              }}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={chosenValidRows.length === 0}
              onClick={handleConfirmUpload}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white"
            >
              <Upload className="w-4 h-4" /> Save {chosenValidRows.length} Work Plan Items
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
