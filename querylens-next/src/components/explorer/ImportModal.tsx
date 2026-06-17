'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { API } from '@/lib/api';

interface ImportModalProps {
  tableName: string;
  tableColumns: string[];
  isOpen: boolean;
  onClose: () => void;
  onImported: () => Promise<void>;
}

export function ImportModal({ tableName, tableColumns, isOpen, onClose, onImported }: ImportModalProps) {
  const [fileColumns, setFileColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [imported, setImported] = useState(0);
  const [errors, setErrors] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!isOpen) return null;

  const parseCsv = (text: string) => {
    const lines = text.trim().split(/\r?\n/);
    const headers = lines[0].split(',').map((item) => item.trim().replace(/^"|"$/g, ''));
    const parsed = lines.slice(1).filter(Boolean).map((line) => {
      const values = line.split(',').map((item) => item.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
      return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? '']));
    });
    return { headers, parsed };
  };

  const handleFile = async (file?: File) => {
    if (!file) return;
    setError(null);
    setDone(false);
    try {
      const text = await file.text();
      let headers: string[] = [];
      let parsed: Record<string, any>[] = [];
      if (file.name.toLowerCase().endsWith('.json')) {
        const json = JSON.parse(text);
        parsed = Array.isArray(json) ? json : [];
        headers = Array.from(new Set(parsed.flatMap((row) => Object.keys(row))));
      } else if (file.name.toLowerCase().endsWith('.csv')) {
        const csv = parseCsv(text);
        headers = csv.headers;
        parsed = csv.parsed;
      } else {
        throw new Error('Only .csv and .json files are supported.');
      }
      setFileColumns(headers);
      setRows(parsed);
      setMapping(Object.fromEntries(headers.map((header) => [header, tableColumns.includes(header) ? header : ''])));
      setImported(0);
      setErrors(0);
    } catch (err: any) {
      setError(err.message || 'Failed to parse file');
    }
  };

  const handleImport = async () => {
    setLoading(true);
    setError(null);
    setImported(0);
    setErrors(0);
    try {
      for (let i = 0; i < rows.length; i += 100) {
        const batch = rows.slice(i, i + 100);
        for (const row of batch) {
          const payload: Record<string, any> = {};
          fileColumns.forEach((fileCol) => {
            const target = mapping[fileCol];
            if (target) payload[target] = row[fileCol];
          });
          try {
            const result = await API.insertRow(tableName, payload);
            if (result.type === 'error') throw new Error(result.message || 'Insert failed');
            setImported((prev) => prev + 1);
          } catch (e) {
            setErrors((prev) => prev + 1);
          }
        }
      }
      setDone(true);
      await onImported();
    } catch (err: any) {
      setError(err.message || 'Import failed');
    } finally {
      setLoading(false);
    }
  };

  const progress = rows.length ? Math.round((imported / rows.length) * 100) : 0;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl bg-surface border border-border rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-[modalFadeIn_0.2s_ease-out]">
        <div className="flex items-center justify-between px-6 py-5 border-b border-border shrink-0">
          <h2 className="text-lg font-display font-semibold text-text-main">Import Rows</h2>
          <button onClick={onClose} className="text-text-2 hover:text-text-main transition-colors cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="flex-grow overflow-y-auto p-6 flex flex-col gap-4">
          {error && <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl font-mono leading-normal">{error}</div>}
          <input type="file" accept=".csv,.json" onChange={(e) => handleFile(e.target.files?.[0])} className="px-4 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main focus:outline-hidden focus:border-rail/30" />
          {rows.length === 0 ? (
            <div className="text-xs text-text-2 p-4 bg-s2 border border-border rounded-xl">Select a CSV or JSON file to preview rows.</div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {fileColumns.map((fileCol) => (
                  <div key={fileCol} className="flex items-center gap-2 text-xs">
                    <span className="font-mono text-text-main flex-1 truncate">{fileCol}</span>
                    <select value={mapping[fileCol] || ''} onChange={(e) => setMapping((prev) => ({ ...prev, [fileCol]: e.target.value }))} className="px-3 py-1.5 border border-border hover:border-rail rounded-md text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer">
                      <option value="" className="bg-surface text-text-main">Skip</option>
                      {tableColumns.map((col) => <option key={col} value={col} className="bg-surface text-text-main">{col}</option>)}
                    </select>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto border border-border rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-s2 text-text-2 font-mono">
                    <tr>{fileColumns.map((col) => <th key={col} className="px-3 py-2">{col}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.slice(0, 5).map((row, index) => (
                      <tr key={index}>{fileColumns.map((col) => <td key={col} className="px-3 py-2 font-mono text-text-main">{String(row[col] ?? '')}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-1">
                <div className="h-2 bg-zinc-100 rounded-full overflow-hidden">
                  <div className="h-full bg-accent" style={{ width: `${progress}%` }} />
                </div>
                <span className="text-xs text-text-2 font-mono">{imported} of {rows.length} rows imported</span>
              </div>
              {done && <div className="text-xs text-text-main p-3 bg-s2 border border-border rounded-xl">Imported {imported} rows, {errors} errors</div>}
            </>
          )}
        </div>
        <div className="p-5 border-t border-border flex items-center justify-end gap-3">
          <button onClick={onClose} disabled={loading} className="px-5 py-2.5 border border-border rounded-full text-xs font-semibold text-text-2 hover:text-text-main transition-colors cursor-pointer disabled:opacity-50">Cancel</button>
          <button onClick={handleImport} disabled={loading || rows.length === 0} className="px-5 py-2.5 bg-accent text-rail font-semibold text-xs rounded-full hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 cursor-pointer">{loading ? 'Importing...' : 'Import'}</button>
        </div>
      </div>
    </div>
  );
}
