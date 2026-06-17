import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// -------------------------------------------------------------
// Connection Store
// -------------------------------------------------------------
interface ConnectionStats {
  total_tables: number;
  total_rows: number;
  total_columns: number;
  database_size: string;
  postgres_version?: string;
  database_name?: string;
}

interface ConnectionState {
  connected: boolean;
  database: string | null;
  host: string | null;
  port: number | null;
  user: string | null;
  dbType: string | null;
  stats: ConnectionStats | null;
  lastUpdated: number | null;
  loadingStatus: boolean;
  setConnection: (connected: boolean, details?: { database: string; host: string; port: number; user: string; type: string }) => void;
  setStats: (stats: ConnectionStats | null) => void;
  touchLastUpdated: () => void;
  setLoadingStatus: (loading: boolean) => void;
  resetConnection: () => void;
}

export const useConnectionStore = create<ConnectionState>((set) => ({
  connected: false,
  database: null,
  host: null,
  port: null,
  user: null,
  dbType: null,
  stats: null,
  lastUpdated: null,
  loadingStatus: false,
  setConnection: (connected, details) => set({
    connected,
    database: details?.database || null,
    host: details?.host || null,
    port: details?.port || null,
    user: details?.user || null,
    dbType: details?.type || null,
    ...(connected ? {} : { stats: null, lastUpdated: null }),
  }),
  setStats: (stats) => set({ stats, lastUpdated: Date.now() }),
  touchLastUpdated: () => set({ lastUpdated: Date.now() }),
  setLoadingStatus: (loadingStatus) => set({ loadingStatus }),
  resetConnection: () => set({
    connected: false,
    database: null,
    host: null,
    port: null,
    user: null,
    dbType: null,
    stats: null,
    lastUpdated: null,
  }),
}));

// -------------------------------------------------------------
// Settings Store (Persisted)
// -------------------------------------------------------------
interface SettingsState {
  rowsPerPage: number;
  dateFormat: 'ISO' | 'Local';
  queryTimeout: number;
  confirmDeleteUpdate: boolean;
  setRowsPerPage: (val: number) => void;
  setDateFormat: (val: 'ISO' | 'Local') => void;
  setQueryTimeout: (val: number) => void;
  setConfirmDeleteUpdate: (val: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      rowsPerPage: 100,
      dateFormat: 'ISO',
      queryTimeout: 30,
      confirmDeleteUpdate: true,
      setRowsPerPage: (rowsPerPage) => set({ rowsPerPage }),
      setDateFormat: (dateFormat) => set({ dateFormat }),
      setQueryTimeout: (queryTimeout) => set({ queryTimeout }),
      setConfirmDeleteUpdate: (confirmDeleteUpdate) => set({ confirmDeleteUpdate }),
    }),
    {
      name: 'querylens-settings',
    }
  )
);

// -------------------------------------------------------------
// Explorer Store
// -------------------------------------------------------------
interface ExplorerState {
  tables: string[];
  selectedTable: string | null;
  activeTab: number; // 0: Overview, 1: Tables, 2: Schema, 3: Relationships, 4: Indexes, 5: Stats, 6: Backups
  searchQuery: string;
  tableData: { columns: string[]; rows: any[]; total: number } | null;
  loadingTableData: boolean;
  schemaData: any | null;
  loadingSchemaData: boolean;
  relationships: any[] | null;
  loadingRelationships: boolean;
  setTables: (tables: string[]) => void;
  refreshTables: () => Promise<string[]>;
  setSelectedTable: (selectedTable: string | null) => void;
  setActiveTab: (activeTab: number) => void;
  setSearchQuery: (searchQuery: string) => void;
  setTableData: (tableData: { columns: string[]; rows: any[]; total: number } | null) => void;
  setLoadingTableData: (loadingTableData: boolean) => void;
  setSchemaData: (schemaData: any | null) => void;
  setLoadingSchemaData: (loadingSchemaData: boolean) => void;
  setRelationships: (relationships: any[] | null) => void;
  setLoadingRelationships: (loadingRelationships: boolean) => void;
  resetExplorer: () => void;
}

export const useExplorerStore = create<ExplorerState>((set) => ({
  tables: [],
  selectedTable: null,
  activeTab: 0,
  searchQuery: '',
  tableData: null,
  loadingTableData: false,
  schemaData: null,
  loadingSchemaData: false,
  relationships: null,
  loadingRelationships: false,
  setTables: (tables) => set({ tables }),
  refreshTables: async () => {
    const { API } = await import('@/lib/api');
    const res = await API.getTables();
    const nextTables = Array.isArray(res?.tables) ? res.tables : [];
    set({ tables: nextTables });
    return nextTables;
  },
  setSelectedTable: (selectedTable) => set({ selectedTable, tableData: null }),
  setActiveTab: (activeTab) => set({ activeTab }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setTableData: (tableData) => set({ tableData }),
  setLoadingTableData: (loadingTableData) => set({ loadingTableData }),
  setSchemaData: (schemaData) => set({ schemaData }),
  setLoadingSchemaData: (loadingSchemaData) => set({ loadingSchemaData }),
  setRelationships: (relationships) => set({ relationships }),
  setLoadingRelationships: (loadingRelationships) => set({ loadingRelationships }),
  resetExplorer: () => set({
    tables: [],
    selectedTable: null,
    activeTab: 0,
    searchQuery: '',
    tableData: null,
    loadingTableData: false,
    schemaData: null,
    loadingSchemaData: false,
    relationships: null,
    loadingRelationships: false,
  }),
}));

// -------------------------------------------------------------
// Query Store (History Persisted)
// -------------------------------------------------------------
interface QueryState {
  currentQuery: string;
  queryHistory: string[];
  lastResults: { columns: string[]; rows: any[] } | null;
  executionTime: number | null;
  rowCount: number | null;
  affectedRows: number | null;
  errorMsg: string | null;
  runningQuery: boolean;
  setCurrentQuery: (val: string) => void;
  addQueryToHistory: (query: string) => void;
  clearHistory: () => void;
  setLastResults: (results: { columns: string[]; rows: any[] } | null) => void;
  setExecutionStats: (time: number | null, rowCount: number | null, affected: number | null) => void;
  setErrorMsg: (msg: string | null) => void;
  setRunningQuery: (val: boolean) => void;
}

export const useQueryStore = create<QueryState>()(
  persist(
    (set) => ({
      currentQuery: '',
      queryHistory: [],
      lastResults: null,
      executionTime: null,
      rowCount: null,
      affectedRows: null,
      errorMsg: null,
      runningQuery: false,
      setCurrentQuery: (currentQuery) => set({ currentQuery }),
      addQueryToHistory: (query) => set((state) => {
        const filtered = state.queryHistory.filter((q) => q !== query);
        const newHistory = [query, ...filtered].slice(0, 10);
        return { queryHistory: newHistory };
      }),
      clearHistory: () => set({ queryHistory: [] }),
      setLastResults: (lastResults) => set({ lastResults }),
      setExecutionStats: (executionTime, rowCount, affectedRows) => set({ executionTime, rowCount, affectedRows }),
      setErrorMsg: (errorMsg) => set({ errorMsg }),
      setRunningQuery: (runningQuery) => set({ runningQuery }),
    }),
    {
      name: 'querylens-query-history',
      partialize: (state) => ({
        currentQuery: state.currentQuery,
        queryHistory: state.queryHistory,
      }) as any, // Only persist editor text and log history
    }
  )
);
