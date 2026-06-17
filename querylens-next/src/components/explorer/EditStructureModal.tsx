'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { API } from '@/lib/api';

interface ColumnDraft {
  originalName?: string;
  column_name: string;
  data_type: string;
  is_nullable: string;
  default: string;
  isNew?: boolean;
  deleted?: boolean;
}

interface EditStructureModalProps {
  tableName: string;
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const DATA_TYPES = ['TEXT', 'VARCHAR(255)', 'INTEGER', 'BIGINT', 'BOOLEAN', 'DATE', 'TIMESTAMP', 'SERIAL', 'FLOAT', 'JSON', 'UUID'];

const emptyColumn = (): ColumnDraft => ({
  column_name: '',
  data_type: 'TEXT',
  is_nullable: 'YES',
  default: '',
  isNew: true,
});

export function EditStructureModal({ tableName, isOpen, onClose, onSaved }: EditStructureModalProps) {
  const [original, setOriginal] = useState<ColumnDraft[]>([]);
  const [columns, setColumns] = useState<ColumnDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setError(null);
    API.getTableColumns(tableName)
      .then((res) => {
        const schema = (res.columns || []).map((col: any) => ({
          originalName: col.column_name,
          column_name: col.column_name,
          data_type: String(col.data_type || 'TEXT').toUpperCase(),
          is_nullable: col.is_nullable || 'YES',
          default: col.default || '',
        }));
        setOriginal(schema);
        setColumns(schema);
      })
      .catch((err) => setError(err.message || 'Failed to load columns'))
      .finally(() => setLoading(false));
  }, [isOpen, tableName]);

  if (!isOpen) return null;

  const updateColumn = (index: number, updates: Partial<ColumnDraft>) => {
    setColumns((prev) => prev.map((col, i) => i === index ? { ...col, ...updates } : col));
  };

  const saveChanges = async () => {
    setSaving(true);
    setError(null);
    try {
      for (const col of columns) {
        if (col.deleted && col.originalName) {
          const result = await API.request(`/api/tables/${encodeURIComponent(tableName)}/columns/drop`, {
            method: 'POST',
            body: JSON.stringify({ name: col.originalName }),
          });
          if (result.type === 'error') throw new Error(result.message);
          continue;
        }
        if (col.deleted) continue;
        if (col.isNew) {
          const result = await API.request(`/api/tables/${encodeURIComponent(tableName)}/columns/add`, {
            method: 'POST',
            body: JSON.stringify({
              name: col.column_name,
              type: col.data_type,
              not_null: col.is_nullable === 'NO',
              default: col.default,
            }),
          });
          if (result.type === 'error') throw new Error(result.message);
          continue;
        }
        const before = original.find((item) => item.originalName === col.originalName);
        if (!before) continue;
        if (before.column_name !== col.column_name) {
          const result = await API.request(`/api/tables/${encodeURIComponent(tableName)}/columns/rename`, {
            method: 'POST',
            body: JSON.stringify({ old_name: before.column_name, new_name: col.column_name }),
          });
          if (result.type === 'error') throw new Error(result.message);
        }
        if (before.data_type !== col.data_type) {
          const result = await API.request(`/api/tables/${encodeURIComponent(tableName)}/columns/alter-type`, {
            method: 'POST',
            body: JSON.stringify({ name: col.column_name, type: col.data_type }),
          });
          if (result.type === 'error') throw new Error(result.message);
        }
      }
      await onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save structure');
    } finally {
      setSaving(false);
    }
  };

  const visibleColumns = columns.filter((col) => !col.deleted);

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl bg-surface border border-border rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-[modalFadeIn_0.2s_ease-out]">
        <div className="flex items-center justify-between px-6 py-5 border-b border-border shrink-0">
          <h2 className="text-lg font-display font-semibold text-text-main">Edit Structure</h2>
          <button onClick={onClose} className="text-text-2 hover:text-text-main transition-colors cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-grow overflow-y-auto p-6 flex flex-col gap-4">
          {error && <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl font-mono leading-normal">{error}</div>}
          {loading ? (
            <div className="text-xs text-text-2 p-4 bg-s2 border border-border rounded-xl">Loading columns...</div>
          ) : visibleColumns.length === 0 ? (
            <div className="text-xs text-text-2 p-4 bg-s2 border border-border rounded-xl">No columns available.</div>
          ) : (
            <div className="flex flex-col gap-2">
              {columns.map((col, index) => col.deleted ? null : (
                <div key={`${col.originalName || 'new'}-${index}`} className="grid grid-cols-1 lg:grid-cols-[1fr_150px_100px_1fr_auto] gap-2 p-3 bg-s2 border border-border rounded-xl">
                  <input value={col.column_name} onChange={(e) => updateColumn(index, { column_name: e.target.value })} className="px-3 py-2 bg-zinc-50 border border-border rounded-xl text-xs text-text-main focus:outline-hidden focus:border-rail/30 font-mono" />
                  <select value={col.data_type} onChange={(e) => updateColumn(index, { data_type: e.target.value })} className="px-3 py-2 border border-border hover:border-rail rounded-xl text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer" title={col.data_type !== (original.find((item) => item.originalName === col.originalName)?.data_type) ? 'Not supported for SQLite' : undefined}>
                    {DATA_TYPES.map((type) => <option key={type} value={type} className="bg-surface text-text-main">{type}</option>)}
                  </select>
                  <label className="flex items-center gap-2 text-xs text-text-2 cursor-pointer">
                    <input type="checkbox" checked={col.is_nullable === 'NO'} onChange={(e) => updateColumn(index, { is_nullable: e.target.checked ? 'NO' : 'YES' })} className="w-4 h-4 cursor-pointer accent-accent" />
                    NOT NULL
                  </label>
                  <input value={col.default} onChange={(e) => updateColumn(index, { default: e.target.value })} placeholder="Default" className="px-3 py-2 bg-zinc-50 border border-border rounded-xl text-xs text-text-main focus:outline-hidden focus:border-rail/30 font-mono" />
                  <button onClick={() => updateColumn(index, { deleted: true })} className="p-2 text-danger hover:text-red-600 transition-colors cursor-pointer" title="Delete column">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <button onClick={() => setColumns((prev) => [...prev, emptyColumn()])} className="flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-md text-xs font-semibold text-text-main hover:bg-zinc-100 transition-colors cursor-pointer w-fit">
            <Plus className="w-3.5 h-3.5" />
            Add Column
          </button>
        </div>
        <div className="p-5 border-t border-border flex items-center justify-end gap-3">
          <button onClick={onClose} disabled={saving} className="px-5 py-2.5 border border-border rounded-full text-xs font-semibold text-text-2 hover:text-text-main transition-colors cursor-pointer disabled:opacity-50">Cancel</button>
          <button onClick={saveChanges} disabled={saving || loading} className="px-5 py-2.5 bg-accent text-rail font-semibold text-xs rounded-full hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 cursor-pointer">{saving ? 'Saving...' : 'Save Changes'}</button>
        </div>
      </div>
    </div>
  );
}
