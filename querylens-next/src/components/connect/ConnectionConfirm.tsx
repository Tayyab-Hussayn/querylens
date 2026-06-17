'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Key, ShieldCheck, Database, Server, User, Cpu } from 'lucide-react';
import { API } from '@/lib/api';
import { useConnectionStore, useExplorerStore } from '@/lib/store';
import { useToast } from '@/components/ui/Toast';
import { Spinner } from '@/components/ui/Spinner';

interface ConnectionConfirmProps {
  engine: string;
  database: string;
  onBack: () => void;
  onSuccess: () => void;
}

interface Defaults {
  db_type: string;
  host: string;
  port: number;
  database: string;
  user: string;
  requires_password: boolean;
}

export function ConnectionConfirm({ engine, database, onBack, onSuccess }: ConnectionConfirmProps) {
  const router = useRouter();
  const { setConnection } = useConnectionStore();
  const { setTables } = useExplorerStore();
  const { showToast } = useToast();

  const [defaults, setDefaults] = useState<Defaults | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [password, setPassword] = useState('');
  const [connecting, setConnecting] = useState(false);

  const fetchDefaults = () => {
    setLoading(true);
    setError(null);
    API.getDefaults(engine, database)
      .then((data) => {
        setDefaults(data);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load connection defaults');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchDefaults();
  }, [engine, database]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!defaults) return;

    setConnecting(true);
    const config = {
      db_type: defaults.db_type,
      host: defaults.host,
      port: defaults.port,
      database: defaults.database,
      user: defaults.user,
      password: defaults.requires_password ? password : '',
    };

    try {
      // 1. Establish connection
      const result = await API.connect(config);
      showToast(`Connected to ${result.database || database}.`, 'success');

      // 2. Save connection details to backend persistence (~/.querylens/connections.json)
      try {
        await API.saveSavedConnection(config);
      } catch (saveErr) {
        console.error('Failed to save connection config persistence:', saveErr);
      }

      // 3. Update Zustand connection store
      setConnection(true, {
        database: result.database || database,
        host: defaults.host,
        port: defaults.port,
        user: defaults.user,
        type: defaults.db_type,
      });

      // 4. Update explorer tables list
      try {
        const tablesRes = await API.getTables();
        setTables(tablesRes.tables || []);
      } catch (tblErr) {
        // fail silently
      }

      onSuccess();
      router.push('/explorer');
    } catch (err: any) {
      showToast(err.message || 'Connection failed', 'error');
    } finally {
      setConnecting(false);
    }
  };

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
          <h3 className="text-base font-semibold text-text-main">Confirm Connection</h3>
          <p className="text-xs text-text-2 mt-0.5">Validate credentials and parameters</p>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-12 gap-3 bg-s2 border border-border rounded-xl">
          <Spinner className="border-t-rail" />
          <span className="text-xs text-text-2">Fetching connection settings...</span>
        </div>
      ) : error ? (
        <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl flex flex-col gap-3 items-center text-center">
          <p>{error}</p>
          <button
            onClick={fetchDefaults}
            className="px-4 py-1.5 bg-rail text-accent rounded-full text-xs font-semibold hover:opacity-90 transition-all cursor-pointer"
          >
            Retry defaults
          </button>
        </div>
      ) : !defaults ? null : (
        <form onSubmit={handleConnect} className="flex flex-col gap-4">
          <div className="bg-s2 border border-border rounded-xl p-4 flex flex-col gap-3 font-mono text-xs text-text-2">
            
            {/* Host info */}
            {!isSqlite && (
              <div className="flex justify-between items-center py-0.5 border-b border-border/40">
                <span className="flex items-center gap-1.5 font-sans font-medium text-text-2">
                  <Server className="w-3.5 h-3.5" /> Host
                </span>
                <span className="text-text-main font-semibold">{defaults.host}:{defaults.port}</span>
              </div>
            )}

            {/* Database info */}
            <div className="flex justify-between items-start py-0.5 border-b border-border/40 gap-4">
              <span className="flex items-center gap-1.5 font-sans font-medium text-text-2 shrink-0">
                <Database className="w-3.5 h-3.5" /> {isSqlite ? 'File Path' : 'Database'}
              </span>
              <span className="text-text-main font-semibold text-right break-all max-w-[70%]">
                {defaults.database}
              </span>
            </div>

            {/* User info */}
            {!isSqlite && (
              <div className="flex justify-between items-center py-0.5">
                <span className="flex items-center gap-1.5 font-sans font-medium text-text-2">
                  <User className="w-3.5 h-3.5" /> Username
                </span>
                <span className="text-text-main font-semibold">{defaults.user}</span>
              </div>
            )}
          </div>

          {/* Password Entry */}
          {!isSqlite && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-text-2 flex items-center justify-between">
                <span>Password</span>
                {!defaults.requires_password && (
                  <span className="text-[10px] bg-green-500/10 text-green-600 font-semibold px-2 py-0.5 rounded-full border border-green-500/20 flex items-center gap-1 font-sans">
                    <ShieldCheck className="w-3 h-3" /> No password required
                  </span>
                )}
              </label>
              
              {defaults.requires_password ? (
                <div className="relative">
                  <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-2" />
                  <input
                    type="password"
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full pl-10 pr-4 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main focus:outline-hidden focus:border-rail/30"
                  />
                </div>
              ) : null}
            </div>
          )}

          {/* Connect Button */}
          <div className="mt-4 pt-4 border-t border-border flex gap-3 justify-end">
            <button
              type="button"
              onClick={onBack}
              disabled={connecting}
              className="px-5 py-2.5 border border-border rounded-full text-xs font-semibold text-text-2 hover:text-text-main bg-white hover:bg-zinc-50 cursor-pointer transition-colors disabled:opacity-50"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={connecting}
              className="px-6 py-2.5 bg-rail text-accent font-bold text-xs rounded-full hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 cursor-pointer flex items-center gap-1.5"
            >
              {connecting ? (
                <>
                  <Spinner className="w-3.5 h-3.5 border-t-accent" />
                  Connecting...
                </>
              ) : (
                'Connect'
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
