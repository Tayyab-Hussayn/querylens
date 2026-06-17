'use client';

import { useEffect, useState } from 'react';
import { 
  Plug, PlugZap, Sliders, Terminal, Info, 
  LogOut, RefreshCw, Trash2
} from 'lucide-react';
import { useConnectionStore, useSettingsStore } from '@/lib/store';
import { useConnectModal } from '@/components/modals/ConnectModal';
import { useToast } from '@/components/ui/Toast';
import { API } from '@/lib/api';
import { DeleteDatabaseModal } from '@/components/settings/DeleteDatabaseModal';

export default function Settings() {
  const { showToast } = useToast();
  const { openModal } = useConnectModal();
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  // Connection Store
  const { connected, database, host, dbType, setConnection, resetConnection } = useConnectionStore();

  // Settings Store
  const { 
    rowsPerPage, dateFormat, queryTimeout, confirmDeleteUpdate,
    setRowsPerPage, setDateFormat, setQueryTimeout, setConfirmDeleteUpdate 
  } = useSettingsStore();

  // Freshly inspect connection status on mount
  useEffect(() => {
    API.getStatus()
      .then((status) => {
        if (status.connected) {
          setConnection(true, {
            database: status.database,
            host: status.host,
            port: status.port,
            user: status.user,
            type: status.type,
          });
        } else {
          resetConnection();
        }
      })
      .catch((err) => {
        console.error('Failed to get backend status in settings:', err);
      });
  }, []);

  const handleDisconnect = async () => {
    if (!confirm('Disconnect from the database?')) return;
    try {
      await API.disconnect();
      resetConnection();
      showToast('Disconnected.', 'success');
    } catch (err: any) {
      showToast(`Disconnect failed: ${err.message}`, 'error');
    }
  };

  const getDbLabel = (type: string | null) => {
    if (!type) return '—';
    if (type === 'postgres') return 'PostgreSQL';
    if (type === 'mysql') return 'MySQL';
    if (type === 'sqlite') return 'SQLite';
    return type;
  };

  const getDeleteDbName = () => {
    if (!database) return '';
    if (dbType !== 'sqlite') return database;
    const fileName = database.split(/[\\/]/).pop() || database;
    return fileName.endsWith('.db') ? fileName.slice(0, -3) : fileName;
  };

  const deleteDbName = getDeleteDbName();

  return (
    <div className="p-6 overflow-y-auto h-full w-full">
      <div className="max-w-[750px] mx-auto flex flex-col gap-6">
      
      {/* Card 1: Connection Settings */}
      <div className="bg-surface border border-border rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2 border-b border-border pb-3 shrink-0">
          {connected ? (
            <Plug className="w-5 h-5 text-accent" />
          ) : (
            <PlugZap className="w-5 h-5 text-danger" />
          )}
          <h2 className="text-lg font-semibold text-text-main">Connection Settings</h2>
        </div>
        <div className="flex flex-col gap-3.5">
          <div className="flex justify-between items-center text-sm">
            <span className="text-text-2 font-medium">Status</span>
            <span className={`font-semibold ${connected ? 'text-green-500' : 'text-danger'}`}>
              {connected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-text-2 font-medium">Database Type</span>
            <span className="text-text-main font-medium">{getDbLabel(dbType)}</span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-text-2 font-medium">Host</span>
            <span className="text-text-main font-mono">{host || '—'}</span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-text-2 font-medium">Database Name</span>
            <span className="text-text-main font-mono">{database || '—'}</span>
          </div>
        </div>
        <div className="flex flex-row gap-3 mt-2 border-t border-border pt-4">
          <button
            onClick={handleDisconnect}
            disabled={!connected}
            className="flex items-center gap-2 px-4 py-2 rounded-full border border-danger/30 text-danger hover:bg-danger/10 text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Disconnect
          </button>
          <button
            onClick={openModal}
            className="flex items-center gap-2 px-4 py-2 rounded-full border border-border text-text-main hover:border-rail text-xs font-semibold cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reconnect / Switch
          </button>
          <button
            onClick={() => setDeleteModalOpen(true)}
            disabled={!connected || !deleteDbName}
            className="flex items-center gap-2 px-4 py-2 rounded-full border border-danger/30 text-danger hover:bg-danger/10 text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Database
          </button>
        </div>
      </div>

      {/* Card 2: Display Preferences */}
      <div className="bg-surface border border-border rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2 border-b border-border pb-3 shrink-0">
          <Sliders className="w-5 h-5 text-accent" />
          <h2 className="text-lg font-semibold text-text-main">Display Preferences</h2>
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex justify-between items-center text-sm">
            <span className="text-text-2 font-medium">Rows per page</span>
            <select
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(parseInt(e.target.value) || 100);
                showToast('Rows per page updated.', 'success');
              }}
              className="px-3.5 py-1.5 border border-border hover:border-rail rounded-xl text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer"
            >
              <option value="25" className="bg-surface text-text-main">25 rows</option>
              <option value="50" className="bg-surface text-text-main">50 rows</option>
              <option value="100" className="bg-surface text-text-main">100 rows</option>
              <option value="500" className="bg-surface text-text-main">500 rows</option>
            </select>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-text-2 font-medium">Date Format</span>
            <select
              value={dateFormat}
              onChange={(e) => {
                setDateFormat(e.target.value as 'ISO' | 'Local');
                showToast('Date format preference updated.', 'success');
              }}
              className="px-3.5 py-1.5 border border-border hover:border-rail rounded-xl text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer"
            >
              <option value="ISO" className="bg-surface text-text-main">ISO (YYYY-MM-DDTHH:MM:SS)</option>
              <option value="Local" className="bg-surface text-text-main">Local String</option>
            </select>
          </div>
        </div>
      </div>

      {/* Card 3: Query Editor Settings */}
      <div className="bg-surface border border-border rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2 border-b border-border pb-3 shrink-0">
          <Terminal className="w-5 h-5 text-accent" />
          <h2 className="text-lg font-semibold text-text-main">Query Editor Settings</h2>
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex justify-between items-center text-sm">
            <span className="text-text-2 font-medium">Default timeout (seconds)</span>
            <input
              type="number"
              value={queryTimeout}
              onChange={(e) => {
                const val = parseInt(e.target.value) || 30;
                if (val > 0) setQueryTimeout(val);
              }}
              className="w-20 px-3.5 py-1.5 bg-zinc-50 border border-border rounded-xl text-xs font-mono text-text-main text-center focus:outline-hidden focus:border-rail/30"
            />
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-text-2 font-medium">Confirm before DELETE/UPDATE</span>
            <input
              type="checkbox"
              checked={confirmDeleteUpdate}
              onChange={(e) => {
                setConfirmDeleteUpdate(e.target.checked);
                showToast('Confirmation requirement preference updated.', 'success');
              }}
              className="w-4 h-4 cursor-pointer accent-accent"
            />
          </div>
        </div>
      </div>

      {/* Card 4: About */}
      <div className="bg-surface border border-border rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2 border-b border-border pb-3 shrink-0">
          <Info className="w-5 h-5 text-accent" />
          <h2 className="text-lg font-semibold text-text-main">About QueryLens</h2>
        </div>
        <div className="flex flex-col gap-3.5 text-sm">
          <div className="flex justify-between items-center">
            <span className="text-text-2 font-medium">App name</span>
            <span className="text-text-main font-medium">QueryLens</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-text-2 font-medium">Stack</span>
            <span className="text-text-main font-medium">Python Flask + PostgreSQL + Next.js</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-text-2 font-medium">Version</span>
            <span className="text-text-main font-mono">1.0.0</span>
          </div>
        </div>
      </div>
      </div>
      {deleteModalOpen && deleteDbName && dbType && (
        <DeleteDatabaseModal
          engine={dbType}
          dbName={deleteDbName}
          onClose={() => setDeleteModalOpen(false)}
        />
      )}
    </div>
  );
}
