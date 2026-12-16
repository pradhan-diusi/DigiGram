import React, { useEffect, useRef, useState } from 'react';
import { Check, Edit3, Plus, Trash2, X } from 'lucide-react';
import { usePinConfirm } from './PinConfirmModal';
import { Modal } from './ui/Primitives';

interface DropdownEditorModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  items: string[];
  onSaveItems: (nextItems: string[], renames: Array<{ from: string; to: string }>) => void;
}

export const DropdownEditorModal: React.FC<DropdownEditorModalProps> = ({
  open,
  onClose,
  title,
  subtitle = 'Add, edit/rename, or select multiple values to delete with PIN',
  items,
  onSaveItems,
}) => {
  const { requestPin } = usePinConfirm();
  const [draft, setDraft] = useState<string[]>(items);
  const [renames, setRenames] = useState<Array<{ from: string; to: string }>>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');
  const [newItem, setNewItem] = useState('');
  const [notice, setNotice] = useState('');
  const wasOpenRef = useRef(false);

  // Initialize draft ONLY when the modal opens (not when parent re-renders with new array reference)
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setDraft(items);
      setRenames([]);
      setSelectedIndices(new Set());
      setEditingIdx(null);
      setEditValue('');
      setNewItem('');
      setNotice('');
    }
    wasOpenRef.current = open;
  }, [open, items]);

  const startEdit = (idx: number) => {
    setEditingIdx(idx);
    setEditValue(draft[idx]);
    setNotice('');
  };

  const commitEdit = () => {
    if (editingIdx === null) return;
    const oldVal = draft[editingIdx];
    const clean = editValue.trim();
    if (!clean) return;
    if (
      clean.toLowerCase() !== oldVal.toLowerCase() &&
      draft.some((x, i) => i !== editingIdx && x.toLowerCase() === clean.toLowerCase())
    ) {
      setNotice(`"${clean}" pehle se list mein maujood hai.`);
      return;
    }
    const next = [...draft];
    next[editingIdx] = clean;
    setDraft(next);
    if (oldVal !== clean) {
      setRenames((prev) => [...prev, { from: oldVal, to: clean }]);
    }
    setEditingIdx(null);
    setEditValue('');
    setNotice('');
  };

  const handleAdd = () => {
    const clean = newItem.trim();
    if (!clean) return;
    if (draft.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      setNotice(`"${clean}" pehle se list mein maujood hai.`);
      setNewItem('');
      return;
    }
    setDraft((prev) => [...prev, clean]);
    setNewItem('');
    setNotice('');
  };

  const toggleSelect = (idx: number) => {
    setNotice('');
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const allSelected = draft.length > 0 && selectedIndices.size === draft.length;

  const toggleSelectAll = () => {
    setNotice('');
    if (allSelected) {
      setSelectedIndices(new Set());
    } else {
      setSelectedIndices(new Set(draft.map((_, i) => i)));
    }
  };

  const applyConfirmedDeletion = (indicesToRemove: Set<number>) => {
    const nextDraft = draft.filter((_, i) => !indicesToRemove.has(i));
    setDraft(nextDraft);
    setSelectedIndices(new Set());
    if (editingIdx !== null && indicesToRemove.has(editingIdx)) {
      setEditingIdx(null);
      setEditValue('');
    }
    // Persist PIN-confirmed deletion immediately so it saves reliably even without clicking Save again
    onSaveItems(nextDraft, renames);
    setRenames([]);
    setNotice(`${indicesToRemove.size} value(s) deleted and saved.`);
  };

  const handleDeleteSingle = (idx: number) => {
    if (draft.length <= 1) {
      setNotice('Kam se kam 1 option list mein rehna zaroori hai.');
      return;
    }
    const label = draft[idx];
    requestPin({
      title: 'Delete Dropdown Value',
      message: `Remove "${label}" from dropdown options?`,
      onConfirm: () => applyConfirmedDeletion(new Set([idx])),
    });
  };

  const handleBulkDelete = () => {
    if (selectedIndices.size === 0) return;
    if (draft.length - selectedIndices.size < 1) {
      setNotice('Sabhi values delete nahi ho sakti — kam se kam 1 option chhodna zaroori hai.');
      return;
    }
    const count = selectedIndices.size;
    const previewNames = draft
      .filter((_, i) => selectedIndices.has(i))
      .slice(0, 3)
      .join(', ');
    const extra = count > 3 ? ` + ${count - 3} more` : '';
    const snapshot = new Set(selectedIndices);

    requestPin({
      title: `Delete ${count} Selected Value${count > 1 ? 's' : ''}`,
      message: `Remove ${count} selected value(s) (${previewNames}${extra})? Sirf ek baar PIN verify karein.`,
      confirmLabel: `Verify PIN & Delete (${count})`,
      onConfirm: () => applyConfirmedDeletion(snapshot),
    });
  };

  const handleApply = () => {
    onSaveItems(draft, renames);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle}>
      <div className="space-y-3.5">
        {/* Add New Option */}
        <div className="flex gap-2">
          <input
            type="text"
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
            placeholder="Add new dropdown option..."
            className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-orange-500 outline-none"
          />
          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold shrink-0"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </div>

        {/* Multi-Select & Bulk Delete Bar */}
        {draft.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                className="h-4 w-4 rounded accent-orange-600"
              />
              <span>
                {selectedIndices.size > 0
                  ? `${selectedIndices.size} of ${draft.length} selected`
                  : `Select multiple (${draft.length} items)`}
              </span>
            </label>

            {selectedIndices.size > 0 && (
              <button
                type="button"
                onClick={handleBulkDelete}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected ({selectedIndices.size})
              </button>
            )}
          </div>
        )}

        {notice && (
          <div className="text-xs font-semibold px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
            {notice}
          </div>
        )}

        {/* List of Options */}
        <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
          {draft.map((item, idx) => {
            const isChecked = selectedIndices.has(idx);
            return (
              <div
                key={`${item}-${idx}`}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors ${
                  isChecked
                    ? 'border-rose-300 bg-rose-50/50'
                    : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                {editingIdx === idx ? (
                  <div className="flex items-center gap-1.5 flex-1">
                    <input
                      type="text"
                      autoFocus
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitEdit();
                        }
                      }}
                      className="flex-1 px-2.5 py-1 rounded-lg border border-orange-400 text-sm bg-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={commitEdit}
                      className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                      title="Save"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingIdx(null)}
                      className="p-1.5 rounded-lg bg-slate-200 text-slate-600 hover:bg-slate-300"
                      title="Cancel"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelect(idx)}
                        className="h-4 w-4 rounded accent-rose-600 shrink-0"
                      />
                      <span className="text-sm font-medium text-slate-800 truncate">{item}</span>
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(idx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50"
                        title="Edit option"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={draft.length <= 1}
                        onClick={() => handleDeleteSingle(idx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                        title="Remove option (PIN required)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white"
          >
            Save Changes
          </button>
        </div>
      </div>
    </Modal>
  );
};
