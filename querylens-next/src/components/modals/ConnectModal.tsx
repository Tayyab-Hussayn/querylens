'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { create } from 'zustand';
import { X, Database, Settings } from 'lucide-react';
import { API } from '@/lib/api';
import { useConnectionStore, useExplorerStore } from '@/lib/store';
import { useToast } from '@/components/ui/Toast';

import { EngineSelector } from '../connect/EngineSelector';
import { DatabasePicker } from '../connect/DatabasePicker';
import { ConnectionConfirm } from '../connect/ConnectionConfirm';

// Zustand store to manage Connect Modal Open/Close
interface ConnectModalStore {
  isOpen: boolean;
  openModal: () => void;
  closeModal: () => void;
}

const useConnectModalStore = create<ConnectModalStore>((set) => ({
  isOpen: false,
  openModal: () => set({ isOpen: true }),
  closeModal: () => set({ isOpen: false }),
}));

export const useConnectModal = useConnectModalStore;

export function ConnectModal() {
  const router = useRouter();
  const { isOpen, closeModal } = useConnectModalStore();
  const { setConnection } = useConnectionStore();
  const { setTables } = useExplorerStore();
  const { showToast } = useToast();

  // Stepper State
  const [step, setStep] = useState(1);
  const [engine, setEngine] = useState('');
  const [database, setDatabase] = useState('');
  const [manualSetup, setManualSetup] = useState(false);

  // Manual Form State
  const [manualDbType, setManualDbType] = useState('postgres');
  const [host, setHost] = useState('localhost');
  const [port, setPort] = useState(5432);
  const [databaseName, setDatabaseName] = useState('');
  const [username, setUsername] = useState('postgres');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const resetWizard = () => {
    setStep(1);
    setEngine('');
    setDatabase('');
    setManualSetup(false);
  };

  const handleClose = () => {
    resetWizard();
    closeModal();
  };

  // Stepper Handlers
  const handleSelectEngine = (selectedEngine: string) => {
    setEngine(selectedEngine);
    if (selectedEngine === 'sqlite') {
      // SQLite skips DB picker since the scanned paths are actually the databases!
      // But wait! Scanned database paths are chosen in DatabasePicker.
      // So SQLite STILL needs Step 2 (DatabasePicker) to choose which sqlite file!
      setStep(2);
    } else {
      setStep(2);
    }
  };

  const handleSelectDatabase = (selectedDb: string) => {
    setDatabase(selectedDb);
    setStep(3);
  };

  // Manual Form Submission
  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const config = {
      db_type: manualDbType,
      host: host.trim() || 'localhost',
      port: port,
      database: databaseName.trim(),
      user: username.trim(),
      password: password,
    };

    try {
      const result = await API.connect(config);
      showToast(`Connected to ${result.database || databaseName.trim()}.`, 'success');
      
      try {
        await API.saveSavedConnection(config);
      } catch (saveErr) {}

      setConnection(true, {
        database: result.database || databaseName.trim(),
        host: host.trim() || 'localhost',
        port: port,
        user: username.trim(),
        type: manualDbType,
      });

      try {
        const tablesResponse = await API.getTables();
        setTables(tablesResponse.tables || []);
      } catch (err) {}

      handleClose();
      router.push('/explorer');
    } catch (err: any) {
      showToast(`Connection failed: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-surface border border-border rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-[modalFadeIn_0.2s_ease-out]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center text-accent">
              <Database className="w-4.5 h-4.5" />
            </div>
            <h2 className="text-lg font-display font-semibold text-text-main">
              {manualSetup ? 'Manual Connection Setup' : 'Database Discovery'}
            </h2>
          </div>
          <button 
            onClick={handleClose}
            className="text-text-2 hover:text-text-main transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Container */}
        <div className="flex-grow overflow-y-auto p-6">
          
          {/* Step Progress Bar (Only show in wizard mode) */}
          {!manualSetup && (
            <div className="flex items-center justify-center gap-2 mb-6 shrink-0">
              <div className={`w-6.5 h-6.5 rounded-full flex items-center justify-center text-[10px] font-bold border transition-colors duration-200
                ${step >= 1 ? 'bg-rail border-rail text-accent' : 'bg-white border-border text-text-2'}`}>
                1
              </div>
              <div className={`w-8 h-0.5 transition-colors duration-200 ${step >= 2 ? 'bg-rail' : 'bg-border'}`} />
              <div className={`w-6.5 h-6.5 rounded-full flex items-center justify-center text-[10px] font-bold border transition-colors duration-200
                ${step >= 2 ? 'bg-rail border-rail text-accent' : 'bg-white border-border text-text-2'}`}>
                2
              </div>
              <div className={`w-8 h-0.5 transition-colors duration-200 ${step >= 3 ? 'bg-rail' : 'bg-border'}`} />
              <div className={`w-6.5 h-6.5 rounded-full flex items-center justify-center text-[10px] font-bold border transition-colors duration-200
                ${step >= 3 ? 'bg-rail border-rail text-accent' : 'bg-white border-border text-text-2'}`}>
                3
              </div>
            </div>
          )}

          {/* Wizard Views */}
          {!manualSetup ? (
            <div className="animate-slide-in">
              {step === 1 && (
                <EngineSelector
                  onSelectEngine={handleSelectEngine}
                  onManualSetup={() => setManualSetup(true)}
                />
              )}
              {step === 2 && (
                <DatabasePicker
                  engine={engine}
                  onSelectDatabase={handleSelectDatabase}
                  onBack={() => setStep(1)}
                />
              )}
              {step === 3 && (
                <ConnectionConfirm
                  engine={engine}
                  database={database}
                  onBack={() => setStep(2)}
                  onSuccess={handleClose}
                />
              )}
            </div>
          ) : (
            // Old Manual Form View (Fallback)
            <form onSubmit={handleManualSubmit} className="flex flex-col gap-4 animate-slide-in">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-text-2">Database Type</label>
                <select
                  value={manualDbType}
                  onChange={(e) => {
                    setManualDbType(e.target.value);
                    if (e.target.value === 'postgres') setPort(5432);
                    else if (e.target.value === 'mysql') setPort(3306);
                  }}
                  className="px-4 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main focus:outline-hidden focus:border-rail/30 cursor-pointer"
                >
                  <option value="postgres">PostgreSQL</option>
                  <option value="mysql">MySQL</option>
                  <option value="sqlite">SQLite</option>
                </select>
              </div>

              {manualDbType !== 'sqlite' && (
                <div className="grid grid-cols-3 gap-4">
                  <div className="col-span-2 flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-text-2">Host</label>
                    <input
                      type="text"
                      value={host}
                      onChange={(e) => setHost(e.target.value)}
                      placeholder="localhost"
                      className="px-4 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main placeholder-text-2 focus:outline-hidden focus:border-rail/30"
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-text-2">Port</label>
                    <input
                      type="number"
                      value={port}
                      onChange={(e) => setPort(parseInt(e.target.value) || 0)}
                      className="px-4 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main placeholder-text-2 focus:outline-hidden focus:border-rail/30"
                      required
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-text-2">
                  {manualDbType === 'sqlite' ? 'SQLite File Path' : 'Database Name'}
                </label>
                <input
                  type="text"
                  value={databaseName}
                  onChange={(e) => setDatabaseName(e.target.value)}
                  placeholder={manualDbType === 'sqlite' ? '/path/to/database.db or :memory:' : 'postgres'}
                  className="px-4 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main placeholder-text-2 focus:outline-hidden focus:border-rail/30"
                  required
                />
              </div>

              {manualDbType !== 'sqlite' && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-text-2">Username</label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="postgres"
                      className="px-4 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main placeholder-text-2 focus:outline-hidden focus:border-rail/30"
                      required
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-text-2">Password</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="px-4 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main placeholder-text-2 focus:outline-hidden focus:border-rail/30"
                    />
                  </div>
                </>
              )}

              {/* Footer */}
              <div className="mt-4 flex gap-3 justify-between items-center border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setManualSetup(false)}
                  className="text-xs font-semibold text-text-2 hover:text-rail underline cursor-pointer transition-colors"
                >
                  Use Auto-Discovery Wizard
                </button>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="px-5 py-2.5 border border-border rounded-full text-xs font-semibold text-text-2 hover:text-text-main bg-white hover:bg-zinc-50 cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-5 py-2.5 bg-rail text-accent font-bold text-xs rounded-full hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 cursor-pointer"
                  >
                    {loading ? 'Connecting...' : 'Connect'}
                  </button>
                </div>
              </div>
            </form>
          )}

        </div>
      </div>
      
      <style>{`
        @keyframes modalFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideInRight {
          from { opacity: 0; transform: translateX(12px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .animate-slide-in {
          animation: slideInRight 0.2s ease-out;
        }
      `}</style>
    </div>
  );
}
