import React, { useEffect, useState } from 'react';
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
  subtitle = 'Add, edit/rename, or remove dropdown values',
  items,
  onSaveItems,
}) => {
  const { requestPin } = usePinConfirm();
  const [draft, setDraft] = useState<string[]>(items);
  const [renames, setRenames] = useState<Array<{ from: string; to: string }>>([]);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');
  const [newItem, setNewItem] = useState('');

  useEffect(() => {
    if (open) {
      setDraft(items);
      setRenames([]);
      setEditingIdx(null);
      setEditValue('');
      setNewItem('');
    }
  }, [open, items]);

  const startEdit = (idx: number) => {
    setEditingIdx(idx);
    setEditValue(draft[idx]);
  };

  const commitEdit = () => {
    if (editingIdx === null) return;
    const oldVal = draft[editingIdx];
    const clean = editValue.trim();
    if (!clean) return;
    if (clean.toLowerCase() !== oldVal.toLowerCase() && draft.some((x, i) => i !== editingIdx && x.toLowerCase() === clean.toLowerCase())) {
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
  };

  const handleAdd = () => {
    const clean = newItem.trim();
    if (!clean) return;
    if (draft.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      setNewItem('');
      return;
    }
    setDraft([...draft, clean]);
    setNewItem('');
  };

  const handleDelete = (idx: number) => {
    if (draft.length <= 1) return;
    const label = draft[idx];
    requestPin({
      title: 'Delete Dropdown Value',
      message: `Remove "${label}" from dropdown options?`,
      onConfirm: () => {
        setDraft((prev) => prev.filter((_, i) => i !== idx));
        if (editingIdx === idx) {
          setEditingIdx(null);
        }
      },
    });
  };

  const handleApply = () => {
    onSaveItems(draft, renames);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle}>
      <div className="space-y-4">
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

        {/* List of Options */}
        <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
          {draft.map((item, idx) => (
            <div
              key={`${item}-${idx}`}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70"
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
                  <span className="text-sm font-medium text-slate-800 truncate">{item}</span>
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
                      onClick={() => handleDelete(idx)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                      title="Remove option"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Cancel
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
