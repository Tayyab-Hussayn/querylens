'use client';

import { useEffect, useState } from 'react';
import { Database, Search, ArrowLeft, Folder, HardDrive } from 'lucide-react';
import { API } from '@/lib/api';
import { Spinner } from '@/components/ui/Spinner';

interface DiscoveredDb {
  name: string;
  size_bytes: number | null;
  display_size: string | null;
}

interface DatabasePickerProps {
  engine: string;
  onSelectDatabase: (db: string) => void;
  onBack: () => void;
}

export function DatabasePicker({ engine, onSelectDatabase, onBack }: DatabasePickerProps) {
  const [databases, setDatabases] = useState<DiscoveredDb[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const fetchDatabases = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await API.getDatabases(engine);
      setDatabases(data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to discover databases');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDatabases();
  }, [engine]);

  const handleCreateDatabase = async () => {
    const name = createName.trim();
    if (!name) {
      setCreateError('Database name is required');
      return;
    }

    setCreateLoading(true);
    setCreateError(null);
    try {
      const result = await API.request('/api/discovery/create-database', {
        method: 'POST',
        body: JSON.stringify({ engine, name }),
      });
      if (!result.success) {
        throw new Error(result.message || 'Failed to create database');
      }
      setCreateName('');
      setShowCreateForm(false);
      await fetchDatabases();
    } catch (err: any) {
      setCreateError(err.message || 'Failed to create database');
    } finally {
      setCreateLoading(false);
    }
  };

  const hideCreateForm = () => {
    setShowCreateForm(false);
    setCreateName('');
    setCreateError(null);
  };

  const filtered = databases.filter((db) =>
    db.name.toLowerCase().includes(search.toLowerCase().trim())
  );

  const isSqlite = engine === 'sqlite';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          className="w-8 h-8 rounded-full border border-border flex items-center justify-center text-text-2 hover:text-rail bg-white hover:bg-zinc-50 cursor-pointer transition-colors"
          title="Go back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h3 className="text-base font-semibold text-text-main">Select Database</h3>
          <p className="text-xs text-text-2 mt-0.5">Discovered databases for {engine === 'postgres' ? 'PostgreSQL' : engine.toUpperCase()}</p>
        </div>
      </div>

      {/* Search Input */}
      <div className="relative shrink-0">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-2" />
        <input
          type="text"
          placeholder={isSqlite ? "Search sqlite file path..." : "Search database name..."}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main placeholder-text-2 focus:outline-hidden focus:border-rail/30"
        />
      </div>

      {showCreateForm && (
        <div className="flex flex-col gap-2">
          <input
            type="text"
            placeholder="Database name"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main placeholder-text-2 focus:outline-hidden focus:border-rail/30"
          />
          <div className="flex items-center gap-3">
            <button
              onClick={handleCreateDatabase}
              disabled={createLoading}
              className="px-4 py-1.5 bg-rail text-accent rounded-full text-xs font-semibold hover:opacity-90 transition-all cursor-pointer"
            >
              {createLoading ? 'Creating...' : 'Create'}
            </button>
            <button
              onClick={hideCreateForm}
              className="text-xs text-text-2 cursor-pointer"
            >
              Cancel
            </button>
          </div>
          {createError && <p className="text-red-400 text-xs">{createError}</p>}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-12 gap-3 bg-s2 border border-border rounded-xl">
          <Spinner className="border-t-rail" />
          <span className="text-xs text-text-2">Discovering databases...</span>
        </div>
      ) : error ? (
        <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl flex flex-col gap-3 items-center text-center">
          <p>{error}</p>
          <button
            onClick={fetchDatabases}
            className="px-4 py-1.5 bg-rail text-accent rounded-full text-xs font-semibold hover:opacity-90 transition-all cursor-pointer"
          >
            Retry Discovery
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-8 text-xs text-text-2 bg-s2 border border-border rounded-xl font-medium">
          <p>{databases.length === 0 ? 'No databases discovered on local system.' : 'No matching databases found.'}</p>
          {databases.length === 0 && (
            <button
              onClick={() => setShowCreateForm(true)}
              className="px-4 py-1.5 bg-rail text-accent rounded-full text-xs font-semibold hover:opacity-90 transition-all cursor-pointer"
            >
              Create New Database
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-text-2">Discovered databases</span>
            <button
              onClick={() => setShowCreateForm(true)}
              className="text-xs text-text-2 cursor-pointer"
            >
              + Create New
            </button>
          </div>
          <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
            {filtered.map((db) => (
              <button
                key={db.name}
                onClick={() => onSelectDatabase(db.name)}
                className="w-full p-3.5 rounded-xl border border-border bg-white hover:border-accent/40 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer group hover:bg-zinc-50/20"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg bg-zinc-100 flex items-center justify-center text-rail shrink-0 group-hover:bg-accent/15 group-hover:text-rail transition-colors">
                    {isSqlite ? <Folder className="w-4 h-4" /> : <Database className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="font-mono text-xs font-semibold text-text-main truncate block break-all">
                      {isSqlite ? db.name.split('/').pop() : db.name}
                    </span>
                    {isSqlite && (
                      <span className="text-[10px] text-text-2 truncate block font-mono mt-0.5">
                        {db.name}
                      </span>
                    )}
                  </div>
                </div>

                {db.display_size && (
                  <span className="text-[10px] font-mono bg-zinc-100 text-text-2 font-semibold px-2 py-0.5 rounded-sm border border-border shrink-0 flex items-center gap-1">
                    <HardDrive className="w-3 h-3 text-text-2" />
                    {db.display_size}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
