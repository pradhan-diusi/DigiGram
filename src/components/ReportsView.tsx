import React, { useRef, useState } from 'react';
import {
  Download,
  Edit3,
  FileSpreadsheet,
  ListChecks,
  Printer,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DigiGramData, ManagedListKey } from '../types';
import { computeProjectSummary, computeWorkerLedger } from '../utils/calculations';
import { formatDateIN, formatINR, getTodayISO } from '../utils/format';
import { getDropdownOptions, getVillageWardOptions } from '../utils/lists';
import { DropdownEditorModal } from './DropdownEditorModal';

interface ReportsViewProps {
  data: DigiGramData;
  selectedProjectId: string | 'ALL';
  onImportData: (incoming: DigiGramData) => void;
  onResetDemo: () => void;
  onClearAll: () => void;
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

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function csvEscape(v: string | number): string {
  const s = String(v ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  data,
  selectedProjectId,
  onImportData,
  onResetDemo,
  onClearAll,
  onSaveManagedList,
  onSaveVillageWardsList,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importMsg, setImportMsg] = useState<string>('');
  const [editingList, setEditingList] = useState<{
    kind: 'list';
    key: ManagedListKey;
    title: string;
  } | { kind: 'wards'; village: string } | null>(null);
  const villageOptions = getDropdownOptions(data, 'villages');
  const [wardVillage, setWardVillage] = useState<string>(villageOptions[0] ?? 'Diusi');

  const scopedProjects =
    selectedProjectId === 'ALL'
      ? data.projects
      : data.projects.filter((p) => p.id === selectedProjectId);

  const summaries = scopedProjects.map((p) => computeProjectSummary(p, data));

  const workerLedgers = data.workers
    .map((w) => computeWorkerLedger(w, selectedProjectId, data.attendance, data.workerPayments))
    .filter((l) => l.totalEquivalentDays > 0 || l.totalPaid > 0);

  const exportExpensesCSV = () => {
    const projMap = new Map(data.projects.map((p) => [p.id, p]));
    const rows = data.expenses.filter(
      (e) => selectedProjectId === 'ALL' || e.projectId === selectedProjectId
    );
    const header = [
      'Date',
      'Project Code',
      'Project Name',
      'Category',
      'SubCategory',
      'Description',
      'Qty',
      'Unit',
      'Rate',
      'Total Amount',
      'Paid Amount',
      'Balance Due',
      'Payment Status',
      'Mode',
      'Vendor',
      'Bill No',
    ];
    const lines = [
      header.join(','),
      ...rows.map((e) => {
        const p = projMap.get(e.projectId);
        return [
          e.date,
          p?.code ?? '',
          p?.name ?? '',
          e.category,
          e.subCategory,
          e.description,
          e.quantity,
          e.unit,
          e.rate,
          e.totalAmount,
          e.paidAmount,
          Math.max(0, e.totalAmount - e.paidAmount),
          e.paymentStatus,
          e.paymentMode,
          e.vendorName,
          e.billNo,
        ]
          .map(csvEscape)
          .join(',');
      }),
    ];
    downloadFile(`digigram-expenses-${getTodayISO()}.csv`, lines.join('\n'), 'text/csv;charset=utf-8;');
  };

  const exportMusterRollCSV = () => {
    const header = [
      'Worker Name',
      'Role',
      'Phone',
      'Daily Wage',
      'Full Days',
      'Half Days',
      'OT Days',
      'Total Equivalent Days',
      'Total Earned (INR)',
      'Total Paid (INR)',
      'Balance Due (INR)',
      'Status',
    ];
    const lines = [
      header.join(','),
      ...workerLedgers.map((l) =>
        [
          l.worker.name,
          l.worker.role,
          l.worker.phone,
          l.worker.defaultDailyWage,
          l.fullDays,
          l.halfDays,
          l.overtimeDays,
          l.totalEquivalentDays,
          l.totalEarned,
          l.totalPaid,
          l.balanceDue,
          l.status,
        ]
          .map(csvEscape)
          .join(',')
      ),
    ];
    downloadFile(`digigram-muster-roll-${getTodayISO()}.csv`, lines.join('\n'), 'text/csv;charset=utf-8;');
  };

  const exportJsonBackup = () => {
    downloadFile(
      `digigram-backup-${getTodayISO()}.json`,
      JSON.stringify(data, null, 2),
      'application/json'
    );
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<DigiGramData>;
        if (!Array.isArray(parsed.projects) || !Array.isArray(parsed.expenses)) {
          setImportMsg('Invalid DigiGram backup file.');
          return;
        }
        onImportData({
          projects: parsed.projects ?? [],
          workPlans: Array.isArray(parsed.workPlans) ? parsed.workPlans : [],
          workers: parsed.workers ?? [],
          vendors: Array.isArray(parsed.vendors) ? parsed.vendors : [],
          assignments: parsed.assignments ?? [],
          attendance: parsed.attendance ?? [],
          workerPayments: parsed.workerPayments ?? [],
          expenses: parsed.expenses ?? [],
          dailyLogs: parsed.dailyLogs ?? [],
          customWorkTypes: Array.isArray(parsed.customWorkTypes) ? parsed.customWorkTypes : [],
          customSchemes: Array.isArray(parsed.customSchemes) ? parsed.customSchemes : [],
          customGramSabhas: Array.isArray(parsed.customGramSabhas) ? parsed.customGramSabhas : [],
          customVillages: Array.isArray(parsed.customVillages) ? parsed.customVillages : [],
          customVillageWards:
            parsed.customVillageWards && typeof parsed.customVillageWards === 'object'
              ? parsed.customVillageWards
              : {},
          customBanks: Array.isArray(parsed.customBanks) ? parsed.customBanks : [],
          managedLists:
            parsed.managedLists && typeof parsed.managedLists === 'object'
              ? parsed.managedLists
              : undefined,
          portalSetup:
            parsed.portalSetup && typeof parsed.portalSetup === 'object'
              ? parsed.portalSetup
              : undefined,
        });
        setImportMsg('Backup restored successfully!');
      } catch {
        setImportMsg('Could not read JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5">
      {/* Action Toolbar */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Gram Sabha Social Audit Report & Backup
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Print Panchayat summary, export Excel/CSV sheets, or backup your offline data
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold"
          >
            <Printer className="w-4 h-4" /> Print / Save PDF
          </button>
          <button
            type="button"
            onClick={exportExpensesCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold"
          >
            <FileSpreadsheet className="w-4 h-4" /> Expenses CSV
          </button>
          <button
            type="button"
            onClick={exportMusterRollCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-semibold"
          >
            <FileSpreadsheet className="w-4 h-4" /> Muster Roll CSV
          </button>
        </div>
      </div>

      {/* Printable Report Sheet */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-6">
        <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
              DigiGram • Gram Sabha Karya & Kharcha Vivaran
            </p>
            <h3 className="text-lg font-bold text-slate-900 mt-0.5">
              {selectedProjectId === 'ALL'
                ? 'Consolidated Gram Sabha Projects Report'
                : scopedProjects[0]?.name ?? 'Project Report'}
            </h3>
          </div>
          <p className="text-xs text-slate-500">Generated on {formatDateIN(getTodayISO())}</p>
        </div>

        {/* Project Budget & Variance Table */}
        <div>
          <h4 className="text-sm font-bold text-slate-900 mb-2">
            1. Project-wise Budget vs Running Cost & Variance
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                  <th className="py-2 px-2.5 font-semibold">Project</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Budget</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Labor</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Material</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Dhulai/Trans</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Total Cost</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summaries.map((s) => (
                  <tr key={s.project.id}>
                    <td className="py-2.5 px-2.5">
                      <span className="font-bold text-slate-900 block">{s.project.name}</span>
                      <span className="text-[11px] text-slate-500">
                        {s.project.code} • {s.project.scheme} ({s.project.physicalProgress}% done)
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-medium">{formatINR(s.budget)}</td>
                    <td className="py-2.5 px-2.5 text-right">{formatINR(s.laborCost)}</td>
                    <td className="py-2.5 px-2.5 text-right">{formatINR(s.materialCost)}</td>
                    <td className="py-2.5 px-2.5 text-right">
                      {formatINR(s.dhulaiCost + s.transportCost)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-bold text-slate-900">
                      {formatINR(s.totalRunningCost)}
                    </td>
                    <td
                      className={`py-2.5 px-2.5 text-right font-bold ${
                        s.varianceAmount >= 0 ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {s.varianceAmount >= 0
                        ? `+${formatINR(s.varianceAmount)}`
                        : `-${formatINR(Math.abs(s.varianceAmount))}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Worker Muster Roll Summary */}
        <div>
          <h4 className="text-sm font-bold text-slate-900 mb-2">
            2. Worker Muster Roll & Wage Settlement Summary
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                  <th className="py-2 px-2.5 font-semibold">Worker</th>
                  <th className="py-2 px-2.5 font-semibold">Role</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Rate/Day</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Days</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Earned</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Paid</th>
                  <th className="py-2 px-2.5 font-semibold text-right">Balance Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workerLedgers.map((l) => (
                  <tr key={l.worker.id}>
                    <td className="py-2 px-2.5 font-bold text-slate-900">{l.worker.name}</td>
                    <td className="py-2 px-2.5 text-slate-600">{l.worker.role}</td>
                    <td className="py-2 px-2.5 text-right">{formatINR(l.worker.defaultDailyWage)}</td>
                    <td className="py-2 px-2.5 text-right">{l.totalEquivalentDays}</td>
                    <td className="py-2 px-2.5 text-right font-semibold">{formatINR(l.totalEarned)}</td>
                    <td className="py-2 px-2.5 text-right text-emerald-700">{formatINR(l.totalPaid)}</td>
                    <td className="py-2 px-2.5 text-right font-bold text-rose-600">
                      {formatINR(Math.max(0, l.balanceDue))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Master Dropdown Lists Manager */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <ListChecks className="w-4 h-4 text-orange-600" />
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            Manage All Dropdown Lists (Add / Edit / Delete Values)
          </h3>
        </div>
        <p className="text-xs text-slate-500">
          Edit values of any dropdown across Projects, Workers, Vendors &amp; Banks. Renaming a value automatically updates matching existing records.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          {(
            [
              { key: 'gramSabhas', title: 'Gram Sabha List' },
              { key: 'villages', title: 'Village Names' },
              { key: 'schemes', title: 'Schemes & Fund Sources' },
              { key: 'workTypes', title: 'Work Categories' },
              { key: 'banks', title: 'Bank Names' },
              { key: 'workerRoles', title: 'Worker Roles' },
              { key: 'vendorTypes', title: 'Vendor Categories' },
            ] as Array<{ key: ManagedListKey; title: string }>
          ).map((item) => {
            const count = getDropdownOptions(data, item.key).length;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setEditingList({ kind: 'list', key: item.key, title: item.title })}
                className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200 hover:border-orange-300 hover:bg-orange-50/50 text-left transition-colors"
              >
                <div>
                  <p className="text-xs font-bold text-slate-800">{item.title}</p>
                  <p className="text-[11px] text-slate-500">{count} values</p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-700 bg-orange-50 px-2 py-1 rounded-lg">
                  <Edit3 className="w-3 h-3" /> Edit
                </span>
              </button>
            );
          })}

          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/60">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-slate-700 mb-1">Wards for Village:</p>
              <select
                value={villageOptions.includes(wardVillage) ? wardVillage : villageOptions[0] ?? ''}
                onChange={(e) => setWardVillage(e.target.value)}
                className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs bg-white"
              >
                {villageOptions.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                const activeVillage = villageOptions.includes(wardVillage)
                  ? wardVillage
                  : villageOptions[0] ?? '';
                if (activeVillage) {
                  setEditingList({ kind: 'wards', village: activeVillage });
                }
              }}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-700 bg-orange-50 hover:bg-orange-100 px-2.5 py-1.5 rounded-lg shrink-0"
            >
              <Edit3 className="w-3 h-3" /> Edit
            </button>
          </div>
        </div>
      </div>

      {/* Data Backup & Workspace Controls */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
        <h3 className="text-sm sm:text-base font-bold text-slate-900">
          Offline Data Backup, Restore & Workspace Reset
        </h3>
        <p className="text-xs text-slate-500">
          Your CRM data is automatically saved locally in this browser (works offline at Gram Sabha sites). Download a JSON backup regularly to keep a safe copy.
        </p>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={exportJsonBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
          >
            <Download className="w-4 h-4" /> Download JSON Backup
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
          >
            <Upload className="w-4 h-4" /> Restore JSON Backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportJson}
            className="hidden"
          />

          <button
            type="button"
            onClick={onResetDemo}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold border border-amber-200"
          >
            <RotateCcw className="w-4 h-4" /> Load Demo Data
          </button>

          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold border border-rose-200"
          >
            <Trash2 className="w-4 h-4" /> Start Empty Workspace
          </button>
        </div>

        {importMsg && <p className="text-xs font-semibold text-emerald-700">{importMsg}</p>}
      </div>

      <DropdownEditorModal
        open={Boolean(editingList)}
        onClose={() => setEditingList(null)}
        title={
          editingList?.kind === 'list'
            ? `Edit ${editingList.title}`
            : editingList?.kind === 'wards'
              ? `Edit Ward List — ${editingList.village}`
              : 'Edit Dropdown'
        }
        items={
          editingList?.kind === 'list'
            ? getDropdownOptions(data, editingList.key)
            : editingList?.kind === 'wards'
              ? getVillageWardOptions(data, editingList.village)
              : []
        }
        onSaveItems={(nextItems, renames) => {
          if (!editingList) return;
          if (editingList.kind === 'list') {
            onSaveManagedList(editingList.key, nextItems, renames);
          } else {
            onSaveVillageWardsList(editingList.village, nextItems, renames);
          }
        }}
      />
    </div>
  );
};
