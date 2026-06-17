'use client';

import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { API } from '@/lib/api';

interface ColumnDraft {
  name: string;
  type: string;
  primary_key: boolean;
  not_null: boolean;
  unique: boolean;
  default: string;
}

interface CreateTableModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => Promise<void>;
}

const DATA_TYPES = ['TEXT', 'VARCHAR(255)', 'INTEGER', 'BIGINT', 'BOOLEAN', 'DATE', 'TIMESTAMP', 'SERIAL', 'FLOAT', 'JSON', 'UUID'];

const emptyColumn = (): ColumnDraft => ({
  name: '',
  type: 'TEXT',
  primary_key: false,
  not_null: false,
  unique: false,
  default: '',
});

export function CreateTableModal({ isOpen, onClose, onCreated }: CreateTableModalProps) {
  const [tableName, setTableName] = useState('');
  const [columns, setColumns] = useState<ColumnDraft[]>([emptyColumn()]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const updateColumn = (index: number, updates: Partial<ColumnDraft>) => {
    setColumns((prev) => prev.map((col, i) => i === index ? { ...col, ...updates } : col));
  };

  const removeColumn = (index: number) => {
    setColumns((prev) => prev.length === 1 ? prev : prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const payloadColumns = columns.map((col) => ({
        name: col.name.trim(),
        type: col.type,
        primary_key: col.primary_key,
        not_null: col.not_null,
        unique: col.unique,
        default: col.default,
      }));
      const result = await API.request('/api/tables/create', {
        method: 'POST',
        body: JSON.stringify({ table_name: tableName.trim(), columns: payloadColumns }),
      });
      if (result.type === 'error') {
        throw new Error(result.message || 'Create table failed');
      }
      await onCreated();
      setTableName('');
      setColumns([emptyColumn()]);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Create table failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl bg-surface border border-border rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-[modalFadeIn_0.2s_ease-out]">
        <div className="flex items-center justify-between px-6 py-5 border-b border-border shrink-0">
          <h2 className="text-lg font-display font-semibold text-text-main">Create New Table</h2>
          <button onClick={onClose} className="text-text-2 hover:text-text-main transition-colors cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="flex-grow overflow-y-auto p-6 flex flex-col gap-4">
          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl font-mono leading-normal">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-text-2">Table name</label>
            <input
              value={tableName}
              onChange={(e) => setTableName(e.target.value)}
              className="px-4 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main focus:outline-hidden focus:border-rail/30 font-mono"
              autoComplete="off"
            />
          </div>

          <div className="flex flex-col gap-3">
            {columns.length === 0 ? (
              <div className="text-xs text-text-2 p-4 bg-s2 border border-border rounded-xl">No columns added.</div>
            ) : (
              columns.map((column, index) => (
                <div key={index} className="grid grid-cols-1 lg:grid-cols-[1fr_150px_1fr_auto] gap-2 p-3 bg-s2 border border-border rounded-xl">
                  <input
                    value={column.name}
                    onChange={(e) => updateColumn(index, { name: e.target.value })}
                    placeholder="Column name"
                    className="px-3 py-2 bg-zinc-50 border border-border rounded-xl text-xs text-text-main focus:outline-hidden focus:border-rail/30 font-mono"
                    autoComplete="off"
                  />
                  <select
                    value={column.type}
                    onChange={(e) => updateColumn(index, { type: e.target.value })}
                    className="px-3 py-2 border border-border hover:border-rail rounded-xl text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer"
                  >
                    {DATA_TYPES.map((type) => (
                      <option key={type} value={type} className="bg-surface text-text-main">{type}</option>
                    ))}
                  </select>
                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-text-2">
                    {['primary_key', 'not_null', 'unique'].map((key) => (
                      <label key={key} className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(column[key as keyof ColumnDraft])}
                          onChange={(e) => updateColumn(index, { [key]: e.target.checked })}
                          className="w-3.5 h-3.5 cursor-pointer accent-accent"
                        />
                        {key.replace('_', ' ').toUpperCase()}
                      </label>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      value={column.default}
                      onChange={(e) => updateColumn(index, { default: e.target.value })}
                      placeholder="Default"
                      className="w-full px-3 py-2 bg-zinc-50 border border-border rounded-xl text-xs text-text-main focus:outline-hidden focus:border-rail/30 font-mono"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={() => removeColumn(index)}
                      className="p-2 text-danger hover:text-red-600 transition-colors cursor-pointer"
                      title="Delete column"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => setColumns((prev) => [...prev, emptyColumn()])}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-md text-xs font-semibold text-text-main hover:bg-zinc-100 transition-colors cursor-pointer w-fit"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Column
          </button>

          <div className="mt-4 flex gap-3 justify-end shrink-0 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-5 py-2.5 border border-border rounded-full text-xs font-semibold text-text-2 hover:text-text-main transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-accent text-rail font-semibold text-xs rounded-full hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 cursor-pointer"
            >
              {loading ? 'Creating...' : 'Create Table'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
