'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Database, Table, AlignJustify, HardDrive, Columns, Zap, 
  Terminal, Search, Layout, ArrowRight, ArrowUpRight, Plus 
} from 'lucide-react';
import { useConnectionStore, useExplorerStore } from '@/lib/store';
import { useConnectModal } from '@/components/modals/ConnectModal';
import { useToast } from '@/components/ui/Toast';
import { API } from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';

interface TableMeta {
  name: string;
  rowsCount: number;
  colsCount: number;
  loading: boolean;
}

export default function Dashboard() {
  const router = useRouter();
  const { connected, stats, lastUpdated, setStats } = useConnectionStore();
  const { openModal } = useConnectModal();
  const { showToast } = useToast();
  
  const { tables, setTables, refreshTables, setSelectedTable, setActiveTab } = useExplorerStore();
  
  const [loadingStats, setLoadingStats] = useState(false);
  const [tableMetaList, setTableMetaList] = useState<TableMeta[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(false);

  const fetchStats = async () => {
    setLoadingStats(true);
    try {
      const response = await API.request('/api/stats');
      setStats(response);
    } catch (err: any) {
      showToast(`Failed to load metrics: ${err.message}`, 'error');
    } finally {
      setLoadingStats(false);
    }
  };

  const loadTableMeta = async (tableList: string[] = []) => {
    setLoadingMeta(true);
    // Initialize temporary meta list with loading state
    const initialList = tableList.map(name => ({
      name,
      rowsCount: 0,
      colsCount: 0,
      loading: true
    }));
    setTableMetaList(initialList);

    // Fetch column count & row counts in parallel/sequence
    const updated = await Promise.all(
      tableList.map(async (name) => {
        try {
          const colRes = await API.getTableColumns(name);
          const dataRes = await API.getTableData(name, { limit: 1 });
          return {
            name,
            rowsCount: dataRes?.total || 0,
            colsCount: (colRes?.columns ?? []).length,
            loading: false
          };
        } catch (e) {
          console.error(`Failed to fetch metadata for ${name}:`, e);
          return {
            name,
            rowsCount: 0,
            colsCount: 0,
            loading: false
          };
        }
      })
    );
    setTableMetaList(updated);
    setLoadingMeta(false);
  };

  useEffect(() => {
    if (connected) {
      if (!lastUpdated || Date.now() - lastUpdated > 60000) {
        fetchStats();
      }
      
      // Load tables list
      refreshTables()
        .then((list) => {
          setTables(list);
          loadTableMeta(list);
        })
        .catch((err) => {
          showToast(`Failed to load tables: ${err.message}`, 'error');
        });
    }
  }, [connected, lastUpdated, refreshTables, setTables]);

  const handleBrowseTable = (tableName: string) => {
    setSelectedTable(tableName);
    setActiveTab(0); // Overview tab
    router.push('/explorer');
  };

  return (
    <div className="p-6 overflow-y-auto h-full flex flex-col gap-6">

      {!connected ? (
        // Empty State
        <div className="flex-1 flex flex-col items-center justify-center p-8 bg-surface border border-border rounded-2xl text-center">
          <div className="w-16 h-16 bg-[--color-accent]/10 rounded-2xl flex items-center justify-center mb-6">
            <Database className="w-8 h-8 text-[--color-accent]" />
          </div>
          <h3 className="text-xl font-display font-semibold mb-2">Connect a database to see insights</h3>
          <p className="text-sm text-[--color-text-muted] max-w-sm mb-6">
            Configure a PostgreSQL connection to display live analytics and overview information.
          </p>
          <button
            onClick={openModal}
            className="flex items-center gap-2 px-6 py-3 rounded-full bg-[--color-accent] text-black font-semibold text-sm hover:opacity-90 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Connect Database
          </button>
        </div>
      ) : (
        // Connected View
        <div className="flex-grow flex flex-col gap-6">
          
          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            
            {/* Card 1: Tables */}
            <div className="bg-surface border border-border p-5 rounded-2xl flex flex-col justify-between">
              <div className="flex items-center justify-between text-text-2 mb-4">
                <span className="text-sm font-semibold">Tables</span>
                <div className="w-8 h-8 rounded-lg bg-zinc-100 flex items-center justify-center text-rail">
                  <Table className="w-4.5 h-4.5" />
                </div>
              </div>
              <div>
                <div className="text-4xl font-mono font-bold tracking-tight text-rail">
                  {loadingStats ? <Skeleton width="64px" height="40px" /> : (stats?.total_tables ?? '—')}
                </div>
                <div className="text-xs text-text-2 mt-1">total tables</div>
              </div>
            </div>

            {/* Card 2: Total Rows */}
            <div className="bg-accent p-5 rounded-2xl flex flex-col justify-between">
              <div className="flex items-center justify-between text-rail/70 mb-4">
                <span className="text-sm font-semibold">Total Rows</span>
                <div className="w-8 h-8 rounded-lg bg-rail/10 flex items-center justify-center text-rail">
                  <AlignJustify className="w-4.5 h-4.5" />
                </div>
              </div>
              <div>
                <div className="text-4xl font-mono font-bold tracking-tight text-rail">
                  {loadingStats ? <Skeleton width="96px" height="40px" className="bg-rail/10" /> : (stats?.total_rows?.toLocaleString() ?? '—')}
                </div>
                <div className="text-xs text-rail/75 mt-1 font-semibold">across all tables</div>
              </div>
            </div>

            {/* Card 3: Database Size */}
            <div className="bg-surface border border-border p-5 rounded-2xl flex flex-col justify-between">
              <div className="flex items-center justify-between text-text-2 mb-4">
                <span className="text-sm font-semibold">Database Size</span>
                <div className="w-8 h-8 rounded-lg bg-zinc-100 flex items-center justify-center text-rail">
                  <HardDrive className="w-4.5 h-4.5" />
                </div>
              </div>
              <div>
                <div className="text-4xl font-mono font-bold tracking-tight text-rail">
                  {loadingStats ? <Skeleton width="96px" height="40px" /> : (stats?.database_size ?? '—')}
                </div>
                <div className="text-xs text-text-2 mt-1">disk usage</div>
              </div>
            </div>

            {/* Card 4: Columns */}
            <div className="bg-rail p-5 rounded-2xl flex flex-col justify-between">
              <div className="flex items-center justify-between text-accent/70 mb-4">
                <span className="text-sm font-semibold">Columns</span>
                <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-accent">
                  <Columns className="w-4.5 h-4.5" />
                </div>
              </div>
              <div>
                <div className="text-4xl font-mono font-bold tracking-tight text-white">
                  {loadingStats ? <Skeleton width="64px" height="40px" className="bg-white/10" /> : (stats?.total_columns ?? '—')}
                </div>
                <div className="text-xs text-accent mt-1">total columns</div>
              </div>
            </div>

          </div>

          {/* Main Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-grow items-start">
            
            {/* Table Overview list */}
            <div className="lg:col-span-2 bg-white border border-border rounded-2xl p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2 border-b border-border pb-4">
                <Table className="w-5 h-5 text-[--color-accent]" />
                <h3 className="text-lg font-semibold text-text-main">Table Overview</h3>
              </div>

              {loadingMeta && tableMetaList.length === 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <div key={index} className="bg-s2 border border-border p-4 rounded-xl flex items-center justify-between gap-4">
                      <div className="flex-1">
                        <Skeleton height="16px" className="mb-2" />
                        <Skeleton width="70%" height="12px" />
                      </div>
                      <Skeleton width="64px" height="28px" />
                    </div>
                  ))}
                </div>
              ) : tableMetaList.length === 0 ? (
                <div className="text-center text-[--color-text-muted] py-8">
                  No tables found in this database.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[450px] overflow-y-auto pr-1 font-mono">
                  {tableMetaList.map((meta) => (
                    <div 
                      key={meta.name} 
                      className="bg-s2 border border-border p-4 rounded-xl flex items-center justify-between gap-4 hover:border-accent/40 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <h4 className="font-semibold text-sm text-text-main truncate mb-1">{meta.name}</h4>
                        <div className="text-xs text-[--color-text-muted] font-sans">
                          {meta.loading ? 'Loading metadata...' : `${meta.rowsCount.toLocaleString()} rows • ${meta.colsCount} columns`}
                        </div>
                      </div>
                      <button
                        onClick={() => handleBrowseTable(meta.name)}
                        className="px-3.5 py-1.5 rounded-full border border-border text-xs font-semibold text-[--color-text-main] hover:border-accent hover:text-text-main flex items-center gap-1 cursor-pointer transition-colors font-sans"
                      >
                        Browse
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Actions Panel */}
            <div className="bg-white border border-border rounded-2xl p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2 border-b border-border pb-4">
                <Zap className="w-5 h-5 text-[--color-accent]" />
                <h3 className="text-lg font-semibold text-text-main">Quick Actions</h3>
              </div>
              <div className="flex flex-col gap-3">
                <button
                  onClick={() => router.push('/query')}
                  className="group relative flex items-start gap-4.5 w-full p-4 bg-white border border-border hover:border-accent/40 rounded-2xl text-left cursor-pointer transition-all"
                >
                  <div className="w-10 h-10 rounded-xl bg-zinc-100 flex items-center justify-center text-rail shrink-0">
                    <Terminal className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0 pr-6">
                    <h4 className="font-semibold text-sm text-text-main group-hover:text-rail transition-colors">New Query</h4>
                    <p className="text-xs text-text-2 mt-0.5 font-normal">Execute custom SQL scripts and analyze performance.</p>
                  </div>
                  <ArrowUpRight className="absolute top-4 right-4 w-4 h-4 text-text-2 group-hover:text-rail group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                </button>
                <button
                  onClick={() => {
                    setActiveTab(0); // Tables Tab or Overview Tab
                    router.push('/explorer');
                  }}
                  className="group relative flex items-start gap-4.5 w-full p-4 bg-white border border-border hover:border-accent/40 rounded-2xl text-left cursor-pointer transition-all"
                >
                  <div className="w-10 h-10 rounded-xl bg-zinc-100 flex items-center justify-center text-rail shrink-0">
                    <Search className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0 pr-6">
                    <h4 className="font-semibold text-sm text-text-main group-hover:text-rail transition-colors">Browse Tables</h4>
                    <p className="text-xs text-text-2 mt-0.5 font-normal">Explore rows, columns, and data schemas.</p>
                  </div>
                  <ArrowUpRight className="absolute top-4 right-4 w-4 h-4 text-text-2 group-hover:text-rail group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                </button>
                <button
                  onClick={() => {
                    setActiveTab(2); // Schema Tab
                    router.push('/explorer');
                  }}
                  className="group relative flex items-start gap-4.5 w-full p-4 bg-white border border-border hover:border-accent/40 rounded-2xl text-left cursor-pointer transition-all"
                >
                  <div className="w-10 h-10 rounded-xl bg-zinc-100 flex items-center justify-center text-rail shrink-0">
                    <Layout className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0 pr-6">
                    <h4 className="font-semibold text-sm text-text-main group-hover:text-rail transition-colors">View Schema</h4>
                    <p className="text-xs text-text-2 mt-0.5 font-normal">Inspect relational constraints and table models.</p>
                  </div>
                  <ArrowUpRight className="absolute top-4 right-4 w-4 h-4 text-text-2 group-hover:text-rail group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                </button>
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
