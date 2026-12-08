import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import type { Project } from '../types';
import { formatINR } from '../utils/format';
import {
  downloadProjectTemplate,
  parseProjectsFile,
  type ParsedProjectRow,
} from '../utils/projectImport';
import { Badge, Modal } from './ui/Primitives';

interface BulkProjectUploadModalProps {
  open: boolean;
  onClose: () => void;
  existingProjects: Project[];
  onImportProjects: (items: Array<Omit<Project, 'id' | 'createdAt'>>) => Project[];
}

export const BulkProjectUploadModal: React.FC<BulkProjectUploadModalProps> = ({
  open,
  onClose,
  existingProjects,
  onImportProjects,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string>('');
  const [rows, setRows] = useState<ParsedProjectRow[]>([]);
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [parseError, setParseError] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const resetState = () => {
    setFileName('');
    setRows([]);
    setSelectedRows(new Set());
    setParseError('');
    setLoading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const processFile = async (file: File) => {
    setParseError('');
    setLoading(true);
    setFileName(file.name);
    try {
      const parsed = await parseProjectsFile(file, existingProjects);
      if (parsed.length === 0) {
        setParseError('File mein koi valid project row nahi mili.');
        setRows([]);
        setSelectedRows(new Set());
      } else {
        setRows(parsed);
        setSelectedRows(
          new Set(parsed.filter((r) => r.valid).map((r) => r.rowNumber))
        );
      }
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : 'Excel/CSV file read karne mein error aaya. Please check format.'
      );
      setRows([]);
      setSelectedRows(new Set());
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const validCount = useMemo(() => rows.filter((r) => r.valid).length, [rows]);
  const invalidCount = rows.length - validCount;
  const chosenValidRows = useMemo(
    () => rows.filter((r) => r.valid && selectedRows.has(r.rowNumber)),
    [rows, selectedRows]
  );

  const toggleRow = (rowNumber: number) => {
    setSelectedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowNumber)) next.delete(rowNumber);
      else next.add(rowNumber);
      return next;
    });
  };

  const handleConfirmImport = () => {
    if (chosenValidRows.length === 0) return;
    onImportProjects(chosenValidRows.map((r) => r.project));
    handleClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Bulk Upload Projects (Excel / CSV)"
      subtitle="Ek sath multiple Gram Sabha projects .xlsx, .xls ya .csv file se upload karein"
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Step 1: Template Download */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs text-slate-600">
            <p className="font-bold text-slate-800">
              Excel / CSV Format Columns:
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Project Name*, Sanctioned Budget*, Village*, Ward No.*, Gram Sabha, Work Category, Scheme, Dates, Supervisor, Phone, Khacchar Rate
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadProjectTemplate('xlsx')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" /> Excel Template
            </button>
            <button
              type="button"
              onClick={() => downloadProjectTemplate('csv')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" /> CSV Template
            </button>
          </div>
        </div>

        {/* Step 2: File Picker / Dropzone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-orange-300 hover:border-orange-500 bg-orange-50/40 hover:bg-orange-50/70 rounded-2xl p-6 text-center cursor-pointer transition-colors"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <FileSpreadsheet className="w-9 h-9 text-orange-600 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-800">
            {loading
              ? 'Reading file...'
              : fileName
                ? `Selected: ${fileName}`
                : 'Click karke Excel (.xlsx / .xls) ya CSV file select karein'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Ya apni Excel/CSV file ko yahan drag &amp; drop karein
          </p>
        </div>

        {parseError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Step 3: Preview Table */}
        {rows.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge tone="slate">Total Rows: {rows.length}</Badge>
                <Badge tone="emerald">Valid: {validCount}</Badge>
                {invalidCount > 0 && <Badge tone="rose">Invalid: {invalidCount}</Badge>}
              </div>
              <button
                type="button"
                onClick={resetState}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 underline"
              >
                Clear &amp; Choose Another File
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
                  <tr>
                    <th className="py-2 px-2.5 w-8"></th>
                    <th className="py-2 px-2.5 font-bold">Row</th>
                    <th className="py-2 px-2.5 font-bold">Code</th>
                    <th className="py-2 px-2.5 font-bold">Project Name</th>
                    <th className="py-2 px-2.5 font-bold">Village &amp; Ward</th>
                    <th className="py-2 px-2.5 font-bold">Scheme</th>
                    <th className="py-2 px-2.5 font-bold text-right">Budget</th>
                    <th className="py-2 px-2.5 font-bold">Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => (
                    <tr
                      key={r.rowNumber}
                      className={r.valid ? 'bg-white' : 'bg-rose-50/50 text-rose-900'}
                    >
                      <td className="py-2 px-2.5">
                        {r.valid ? (
                          <input
                            type="checkbox"
                            checked={selectedRows.has(r.rowNumber)}
                            onChange={() => toggleRow(r.rowNumber)}
                            className="rounded accent-orange-600"
                          />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-slate-500 font-mono">#{r.rowNumber}</td>
                      <td className="py-2 px-2.5 font-mono text-[11px]">{r.project.code}</td>
                      <td className="py-2 px-2.5">
                        <div className="font-semibold text-slate-900 max-w-[200px] truncate">
                          {r.project.name || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {r.project.workType} • {r.project.gramSabha}
                        </div>
                      </td>
                      <td className="py-2 px-2.5">
                        {r.project.village ? `${r.project.village} • ` : ''}
                        {r.project.ward || '—'}
                      </td>
                      <td className="py-2 px-2.5 text-[11px]">{r.project.scheme}</td>
                      <td className="py-2 px-2.5 text-right font-bold">
                        {r.project.sanctionedBudget > 0
                          ? formatINR(r.project.sanctionedBudget)
                          : '—'}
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
            onClick={handleClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={chosenValidRows.length === 0}
            onClick={handleConfirmImport}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white"
          >
            <Upload className="w-4 h-4" />
            Upload {chosenValidRows.length} Project{chosenValidRows.length === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
