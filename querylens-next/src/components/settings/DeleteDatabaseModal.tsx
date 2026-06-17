'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { API } from '@/lib/api';
import { useConnectionStore } from '@/lib/store';
import { useToast } from '@/components/ui/Toast';

interface DeleteDatabaseModalProps {
  engine: string;
  dbName: string;
  onClose: () => void;
}

export function DeleteDatabaseModal({ engine, dbName, onClose }: DeleteDatabaseModalProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const { resetConnection } = useConnectionStore();
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isValid = inputValue === `Delete ${dbName}`;

  const handleConfirm = async () => {
    if (!isValid || loading) return;

    setLoading(true);
    setError(null);
    try {
      await API.request('/api/connections/disconnect', { method: 'POST' });
      const result = await API.request('/api/discovery/delete-database', {
        method: 'DELETE',
        body: JSON.stringify({ engine, name: dbName }),
      });
      if (!result.success) {
        throw new Error(result.message || 'Failed to delete database');
      }
      resetConnection();
      showToast(`Deleted database ${dbName}.`, 'success');
      onClose();
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Failed to delete database');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-surface border border-border rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-[modalFadeIn_0.2s_ease-out]">
        <div className="p-5 border-b border-border flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-danger" />
          <h2 className="text-lg font-semibold text-text-main">Delete Database</h2>
        </div>
        <div className="p-5 flex flex-col gap-4">
          <p className="text-sm text-text-2">
            To confirm, type "Delete {dbName}" in the box below
          </p>
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={`Type "Delete ${dbName}" to confirm`}
            className="w-full px-3.5 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main placeholder-text-2 focus:outline-hidden focus:border-rail/30"
          />
          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl font-mono leading-normal">
              {error}
            </div>
          )}
        </div>
        <div className="p-5 border-t border-border flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-full border border-border text-text-main hover:border-rail text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!isValid || loading}
            className="px-4 py-2 rounded-full border border-danger/30 text-danger hover:bg-danger/10 text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
          >
            {loading ? 'Deleting...' : 'Delete Database'}
          </button>
        </div>
      </div>
    </div>
  );
}
