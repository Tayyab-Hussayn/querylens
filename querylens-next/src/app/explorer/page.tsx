'use client';

import { useEffect, useState } from 'react';
import { 
  Search, Table, Plus, RefreshCw, Edit2, Trash2, 
  GitFork, Download, AlertTriangle, DatabaseZap, Database,
  MoreVertical, Copy, Filter, ArrowUpDown, X, Upload, BarChart3, Link2
} from 'lucide-react';
import { useConnectionStore, useExplorerStore, useSettingsStore } from '@/lib/store';
import { useConnectModal } from '@/components/modals/ConnectModal';
import { useToast } from '@/components/ui/Toast';
import { API } from '@/lib/api';
import { Spinner } from '@/components/ui/Spinner';
import { Skeleton } from '@/components/ui/Skeleton';
import { TabBar } from '@/components/layout/TabBar';
import { RowFormModal } from '@/components/modals/RowFormModal';
import { CreateTableModal } from '@/components/explorer/CreateTableModal';
import { EditStructureModal } from '@/components/explorer/EditStructureModal';
import { ImportModal } from '@/components/explorer/ImportModal';

interface ColumnSchema {
  column_name: string;
  data_type: string;
  is_nullable?: string;
  default?: string | null;
}

interface FilterRule {
  column: string;
  operator: string;
  value: string;
}

export default function Explorer() {
  const { connected, dbType, database } = useConnectionStore();
  const { openModal } = useConnectModal();
  const { showToast } = useToast();
  
  // Settings Store
  const { rowsPerPage, dateFormat, confirmDeleteUpdate } = useSettingsStore();

  // Explorer Store
  const { 
    tables, selectedTable, activeTab, searchQuery, tableData, loadingTableData,
    schemaData, loadingSchemaData, relationships, loadingRelationships,
    setTables, refreshTables: refreshTablesStore, setSelectedTable, setSearchQuery, setTableData, setLoadingTableData,
    setSchemaData, setLoadingSchemaData, setRelationships, setLoadingRelationships, setActiveTab
  } = useExplorerStore();

  // Modal State
  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState('');
  const [modalColumns, setModalColumns] = useState<string[]>([]);
  const [modalColumnSchema, setModalColumnSchema] = useState<ColumnSchema[]>([]);
  const [modalInitialValues, setModalInitialValues] = useState<Record<string, any>>({});
  const [modalPkCol, setModalPkCol] = useState<string | undefined>(undefined);
  const [modalSubmitLabel, setModalSubmitLabel] = useState('Save');
  const [modalSubmitHandler, setModalSubmitHandler] = useState<(payload: Record<string, any>) => Promise<void>>(() => async () => {});
  const [createTableOpen, setCreateTableOpen] = useState(false);
  const [openActionMenu, setOpenActionMenu] = useState<string | null>(null);
  const [renamingTable, setRenamingTable] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTableName, setDeleteTableName] = useState<string | null>(null);
  const [deleteTableInput, setDeleteTableInput] = useState('');
  const [duplicateTableName, setDuplicateTableName] = useState<string | null>(null);
  const [duplicateTarget, setDuplicateTarget] = useState('');
  const [duplicateIncludeData, setDuplicateIncludeData] = useState(false);
  const [tableActionLoading, setTableActionLoading] = useState(false);
  const [tableActionError, setTableActionError] = useState<string | null>(null);
  const [selectedRowIds, setSelectedRowIds] = useState<any[]>([]);
  const [sortCol, setSortCol] = useState('');
  const [sortDir, setSortDir] = useState<'ASC' | 'DESC'>('ASC');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState<FilterRule[]>([]);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [editStructureOpen, setEditStructureOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [indexes, setIndexes] = useState<any[]>([]);
  const [indexAvailableColumns, setIndexAvailableColumns] = useState<string[]>([]);
  const [loadingIndexes, setLoadingIndexes] = useState(false);
  const [indexesError, setIndexesError] = useState<string | null>(null);
  const [indexName, setIndexName] = useState('');
  const [indexColumns, setIndexColumns] = useState<string[]>([]);
  const [indexUnique, setIndexUnique] = useState(false);
  const [indexSubmitting, setIndexSubmitting] = useState(false);
  const [statsData, setStatsData] = useState<any | null>(null);
  const [tableSizes, setTableSizes] = useState<any[]>([]);
  const [loadingStats, setLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [relationshipColumns, setRelationshipColumns] = useState<Record<string, string[]>>({});
  const [relationshipFormOpen, setRelationshipFormOpen] = useState(false);
  const [relationshipForm, setRelationshipForm] = useState({
    table: '',
    column: '',
    ref_table: '',
    ref_column: '',
    constraint_name: '',
  });
  const [relationshipError, setRelationshipError] = useState<string | null>(null);
  const [relationshipSaving, setRelationshipSaving] = useState(false);
  const [backups, setBackups] = useState<any[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [backupCreating, setBackupCreating] = useState(false);
  const [restoreBackupItem, setRestoreBackupItem] = useState<any | null>(null);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [globalSearchResults, setGlobalSearchResults] = useState<Record<string, any[]>>({});
  const [globalSearchLoading, setGlobalSearchLoading] = useState(false);
  const [highlightedSearchRow, setHighlightedSearchRow] = useState<any | null>(null);
  const [loadingTables, setLoadingTables] = useState(false);

  // Pagination offset state
  const [offset, setOffset] = useState(0);

  // Table row counts for sidebar badges
  const [tableRowCounts, setTableRowCounts] = useState<Record<string, number>>({});

  // Reset offset on table change
  useEffect(() => {
    setOffset(0);
    setSelectedRowIds([]);
    setSortCol('');
    setSortDir('ASC');
    setFilters([]);
  }, [selectedTable]);

  const refreshTables = async () => {
    setLoadingTables(true);
    try {
      return await refreshTablesStore();
    } finally {
      setLoadingTables(false);
    }
  };

  // Fetch Tables list on mount
  useEffect(() => {
    if (connected && tables.length === 0) {
      refreshTables()
        .catch((err) => {
          showToast(`Failed to load tables: ${err.message}`, 'error');
        });
    }
  }, [connected, tables.length]);

  // Load table row counts for sidebar badges
  useEffect(() => {
    if (connected && tables.length > 0) {
      tables.forEach(async (tableName) => {
        try {
          const dataRes = await API.getTableData(tableName, { limit: 1 });
          setTableRowCounts((prev) => ({ ...prev, [tableName]: dataRes.total || 0 }));
        } catch (e) {
          // ignore
        }
      });
    }
  }, [connected, tables]);

  // Load selected table data
  const loadTableData = async (tableName: string, currentOffset?: number) => {
    setLoadingTableData(true);
    try {
      const targetOffset = currentOffset !== undefined ? currentOffset : offset;
      const params: Record<string, any> = { limit: rowsPerPage, offset: targetOffset };
      if (sortCol) {
        params.sort_col = sortCol;
        params.sort_dir = sortDir;
      }
      if (filters.length > 0) {
        params.filters = JSON.stringify(filters);
      }
      const data = await API.getTableData(tableName, params);
      setTableData({
        columns: Array.isArray(data?.columns) ? data.columns : [],
        rows: Array.isArray(data?.rows) ? data.rows : [],
        total: Number(data?.total ?? data?.row_count ?? 0),
      });
      setSelectedRowIds([]);
    } catch (err: any) {
      showToast(`Failed to load data: ${err.message}`, 'error');
      setTableData(null);
    } finally {
      setLoadingTableData(false);
    }
  };

  // React to table selection or settings/tab/offset changes
  useEffect(() => {
    if (connected && selectedTable && (activeTab === 0 || activeTab === 1)) {
      loadTableData(selectedTable, offset);
    }
  }, [connected, selectedTable, activeTab, rowsPerPage, offset, sortCol, sortDir, filters]);

  // React to Schema, Relationships, Indexes, and Stats tab activation
  useEffect(() => {
    if (!connected) return;

    if (activeTab === 2 && !schemaData) {
      fetchSchema();
    } else if (activeTab === 3 && !relationships) {
      fetchRelationships();
    } else if (activeTab === 4 && selectedTable) {
      fetchIndexes();
    } else if (activeTab === 5) {
      fetchStats();
    } else if (activeTab === 6) {
      fetchBackups();
    }
  }, [connected, activeTab, selectedTable]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      }
      if (event.key === 'Escape') {
        setGlobalSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!globalSearchOpen) return;
    if (!globalSearchQuery.trim()) {
      setGlobalSearchResults({});
      setGlobalSearchLoading(false);
      return;
    }
    setGlobalSearchLoading(true);
    const timer = window.setTimeout(() => {
      API.request(`/api/search?q=${encodeURIComponent(globalSearchQuery.trim())}`)
        .then((res) => setGlobalSearchResults(res.results || {}))
        .catch(() => setGlobalSearchResults({}))
        .finally(() => setGlobalSearchLoading(false));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [globalSearchOpen, globalSearchQuery]);

  const fetchSchema = async () => {
    setLoadingSchemaData(true);
    try {
      const res = await API.request('/api/schema');
      setSchemaData(res.schema || {});
    } catch (err: any) {
      showToast(`Failed to load schema: ${err.message}`, 'error');
    } finally {
      setLoadingSchemaData(false);
    }
  };

  const fetchRelationships = async () => {
    setLoadingRelationships(true);
    try {
      const [res, schema] = await Promise.all([
        API.request('/api/relationships'),
        API.request('/api/schema'),
      ]);
      setRelationships(Array.isArray(res?.relationships) ? res.relationships : []);
      setSchemaData(schema?.schema || {});
      const colMap: Record<string, string[]> = {};
      Object.entries(schema?.schema || {}).forEach(([table, cols]: [string, any]) => {
        colMap[table] = (Array.isArray(cols) ? cols : []).map((col: any) => col.column_name).filter(Boolean);
      });
      setRelationshipColumns(colMap);
    } catch (err: any) {
      showToast(`Failed to load relationships: ${err.message}`, 'error');
    } finally {
      setLoadingRelationships(false);
    }
  };

  const fetchBackups = async () => {
    setLoadingBackups(true);
    setBackupError(null);
    try {
      const res = await API.request('/api/backups');
      setBackups(Array.isArray(res?.backups) ? res.backups : []);
    } catch (err: any) {
      setBackupError(err.message || 'Failed to load backups');
    } finally {
      setLoadingBackups(false);
    }
  };

  const fetchIndexes = async () => {
    if (!selectedTable) return;
    setLoadingIndexes(true);
    setIndexesError(null);
    try {
      const [res, columns] = await Promise.all([
        API.request(`/api/tables/${encodeURIComponent(selectedTable)}/indexes`),
        API.getTableColumns(selectedTable),
      ]);
      setIndexes(Array.isArray(res?.indexes) ? res.indexes : []);
      setIndexAvailableColumns((Array.isArray(columns?.columns) ? columns.columns : []).map((col: any) => col.column_name).filter(Boolean));
    } catch (err: any) {
      setIndexesError(err.message || 'Failed to load indexes');
    } finally {
      setLoadingIndexes(false);
    }
  };

  const fetchStats = async () => {
    setLoadingStats(true);
    setStatsError(null);
    try {
      const [stats, sizes] = await Promise.all([
        API.request('/api/stats'),
        API.request('/api/tables/sizes'),
      ]);
      setStatsData(stats);
      setTableSizes(Array.isArray(sizes?.sizes) ? sizes.sizes : []);
    } catch (err: any) {
      setStatsError(err.message || 'Failed to load stats');
    } finally {
      setLoadingStats(false);
    }
  };

  const handleCreateIndex = async () => {
    if (!selectedTable) return;
    setIndexSubmitting(true);
    setIndexesError(null);
    try {
      const result = await API.request(`/api/tables/${encodeURIComponent(selectedTable)}/indexes/create`, {
        method: 'POST',
        body: JSON.stringify({ index_name: indexName.trim(), columns: indexColumns, unique: indexUnique }),
      });
      if (result.type === 'error') throw new Error(result.message || 'Create index failed');
      setIndexName('');
      setIndexColumns([]);
      setIndexUnique(false);
      await fetchIndexes();
      showToast('Index created.', 'success');
    } catch (err: any) {
      setIndexesError(err.message || 'Create index failed');
    } finally {
      setIndexSubmitting(false);
    }
  };

  const handleDropIndex = async (name: string) => {
    if (!selectedTable) return;
    try {
      const result = await API.request(`/api/tables/${encodeURIComponent(selectedTable)}/indexes/${encodeURIComponent(name)}`, { method: 'DELETE' });
      if (result.type === 'error') throw new Error(result.message || 'Drop index failed');
      await fetchIndexes();
      showToast('Index deleted.', 'success');
    } catch (err: any) {
      setIndexesError(err.message || 'Drop index failed');
    }
  };

  const handleStructureSaved = async () => {
    setSchemaData(null);
    if (selectedTable) {
      await loadTableData(selectedTable, offset);
    }
    showToast('Table structure updated.', 'success');
  };

  const selectSearchResult = (table: string, row: any) => {
    setHighlightedSearchRow(row);
    setSelectedTable(table);
    setActiveTab(1);
    setGlobalSearchOpen(false);
  };

  const openRelationshipForm = () => {
    const firstTable = tables[0] || '';
    const secondTable = tables[1] || firstTable;
    const firstColumn = relationshipColumns[firstTable]?.[0] || '';
    const secondColumn = relationshipColumns[secondTable]?.[0] || '';
    setRelationshipForm({
      table: firstTable,
      column: firstColumn,
      ref_table: secondTable,
      ref_column: secondColumn,
      constraint_name: firstTable && firstColumn ? `fk_${firstTable}_${firstColumn}` : '',
    });
    setRelationshipFormOpen(true);
    setRelationshipError(null);
  };

  const updateRelationshipForm = (updates: Partial<typeof relationshipForm>) => {
    setRelationshipForm((prev) => {
      const next = { ...prev, ...updates };
      if (updates.table) {
        next.column = relationshipColumns[updates.table]?.[0] || '';
      }
      if (updates.ref_table) {
        next.ref_column = relationshipColumns[updates.ref_table]?.[0] || '';
      }
      if ((updates.table || updates.column) && next.table && next.column) {
        next.constraint_name = `fk_${next.table}_${next.column}`;
      }
      return next;
    });
  };

  const handleAddRelationship = async () => {
    setRelationshipSaving(true);
    setRelationshipError(null);
    try {
      const result = await API.request('/api/relationships/add', {
        method: 'POST',
        body: JSON.stringify(relationshipForm),
      });
      if (result.type === 'error') throw new Error(result.message || 'Add relationship failed');
      setRelationshipFormOpen(false);
      await fetchRelationships();
      showToast('Relationship added.', 'success');
    } catch (err: any) {
      setRelationshipError(err.message || 'Add relationship failed');
    } finally {
      setRelationshipSaving(false);
    }
  };

  const handleDropRelationship = async (rel: any) => {
    try {
      const result = await API.request(`/api/relationships/${encodeURIComponent(rel.constraint_name)}`, {
        method: 'DELETE',
        body: JSON.stringify({ table: rel.from_table }),
      });
      if (result.type === 'error') throw new Error(result.message || 'Drop relationship failed');
      await fetchRelationships();
      showToast('Relationship deleted.', 'success');
    } catch (err: any) {
      showToast(`Relationship delete failed: ${err.message}`, 'error');
    }
  };

  const handleCreateBackup = async () => {
    setBackupCreating(true);
    setBackupError(null);
    try {
      const result = await API.request('/api/backups/create', {
        method: 'POST',
        body: JSON.stringify({ engine: dbType }),
      });
      if (result.success === false) throw new Error(result.message || 'Backup failed');
      await fetchBackups();
      showToast('Backup created.', 'success');
    } catch (err: any) {
      setBackupError(err.message || 'Backup failed');
    } finally {
      setBackupCreating(false);
    }
  };

  const handleDeleteBackup = async (backup: any) => {
    try {
      await API.request(`/api/backups/${encodeURIComponent(backup.filename)}`, { method: 'DELETE' });
      await fetchBackups();
      showToast('Backup deleted.', 'success');
    } catch (err: any) {
      setBackupError(err.message || 'Delete backup failed');
    }
  };

  const handleRestoreBackup = async (backup?: any) => {
    setRestoreLoading(true);
    setRestoreMessage(null);
    try {
      let payload: Record<string, any> = { engine: dbType };
      if (backup) {
        payload.path = backup.path;
      } else if (restoreFile) {
        setRestoreMessage('Restore from uploaded file requires the file to be available to the backend.');
        setRestoreLoading(false);
        return;
      }
      const result = await API.request('/api/backups/restore', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!result.success) throw new Error(result.message || 'Restore failed');
      setRestoreMessage(result.message || 'Backup restored.');
      setRestoreBackupItem(null);
      showToast('Backup restored.', 'success');
    } catch (err: any) {
      setRestoreMessage(err.message || 'Restore failed');
    } finally {
      setRestoreLoading(false);
    }
  };

  const formatValue = (val: any) => {
    if (val === null || val === undefined) return '';
    const isoRegex = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/;
    if (typeof val === 'string' && isoRegex.test(val)) {
      if (dateFormat === 'Local') {
        try {
          return new Date(val).toLocaleString();
        } catch (e) {
          return val;
        }
      }
    }
    return String(val);
  };

  // --- CRUD Operations ---
  const handleAddRow = async () => {
    if (!selectedTable) return;
    try {
      // Get table columns
      const colRes = await API.getTableColumns(selectedTable);
      const schema = Array.isArray(colRes?.columns) ? colRes.columns : [];
      const cols = schema.map((c: any) => c.column_name).filter(Boolean);
      
      setModalTitle(`Add Row to "${selectedTable}"`);
      setModalColumns(cols);
      setModalColumnSchema(schema);
      setModalInitialValues({});
      setModalPkCol(cols[0]); // first column as identifier
      setModalSubmitLabel('Insert');
      setModalSubmitHandler(() => async (payload: Record<string, any>) => {
        const result = await API.insertRow(selectedTable, payload);
        if (result.type === 'error') {
          throw new Error(result.message || 'Insert failed');
        }
        showToast('Row inserted successfully.', 'success');
        loadTableData(selectedTable);
      });
      setModalOpen(true);
    } catch (err: any) {
      showToast(`Failed to load columns: ${err.message}`, 'error');
    }
  };

  const handleEditRow = async (row: any) => {
    if (!selectedTable || !tableData) return;
    const pkCol = tableData.columns[0];
    const rowId = row[pkCol];
    let schema: ColumnSchema[] = [];
    try {
      const colRes = await API.getTableColumns(selectedTable);
      schema = Array.isArray(colRes?.columns) ? colRes.columns : [];
    } catch (e) {
      schema = [];
    }

    setModalTitle(`Edit Row ${rowId} in "${selectedTable}"`);
    setModalColumns(tableData.columns);
    setModalColumnSchema(schema);
    setModalInitialValues(row);
    setModalPkCol(pkCol);
    setModalSubmitLabel('Save');
    setModalSubmitHandler(() => async (payload: Record<string, any>) => {
      if (Object.keys(payload).length === 0) {
        throw new Error('No changes to save');
      }
      if (confirmDeleteUpdate && !confirm('Save changes to this row?')) {
        return;
      }
      const result = await API.updateRow(selectedTable, rowId, payload, pkCol);
      if (result.type === 'error') {
        throw new Error(result.message || 'Update failed');
      }
      showToast('Row updated successfully.', 'success');
      loadTableData(selectedTable);
    });
    setModalOpen(true);
  };

  const handleDeleteRow = async (row: any) => {
    if (!selectedTable || !tableData) return;
    const pkCol = tableData.columns[0];
    const rowId = row[pkCol];

    if (confirmDeleteUpdate && !confirm(`Delete row ${rowId} from "${selectedTable}"? This cannot be undone.`)) {
      return;
    }

    try {
      const result = await API.deleteRow(selectedTable, rowId, pkCol);
      if (result.type === 'error') {
        throw new Error(result.message || 'Delete failed');
      }
      showToast('Row deleted.', 'success');
      loadTableData(selectedTable);
    } catch (err: any) {
      showToast(`Delete failed: ${err.message}`, 'error');
    }
  };

  const handleCreateTableDone = async () => {
    await refreshTables();
    showToast('Table created successfully.', 'success');
  };

  const handleRenameTable = async (oldName: string) => {
    const newName = renameValue.trim();
    if (!newName || newName === oldName) {
      setRenamingTable(null);
      return;
    }
    try {
      const result = await API.request('/api/tables/rename', {
        method: 'POST',
        body: JSON.stringify({ old_name: oldName, new_name: newName }),
      });
      if (result.type === 'error') throw new Error(result.message || 'Rename failed');
      await refreshTables();
      if (selectedTable === oldName) setSelectedTable(newName);
      setRenamingTable(null);
      showToast('Table renamed.', 'success');
    } catch (err: any) {
      showToast(`Rename failed: ${err.message}`, 'error');
    }
  };

  const handleDeleteTable = async () => {
    if (!deleteTableName) return;
    setTableActionLoading(true);
    setTableActionError(null);
    try {
      const result = await API.request(`/api/tables/${encodeURIComponent(deleteTableName)}`, { method: 'DELETE' });
      if (result.type === 'error') throw new Error(result.message || 'Delete table failed');
      await refreshTables();
      if (selectedTable === deleteTableName) setSelectedTable(null);
      setDeleteTableName(null);
      setDeleteTableInput('');
      showToast('Table deleted.', 'success');
    } catch (err: any) {
      setTableActionError(err.message || 'Delete table failed');
    } finally {
      setTableActionLoading(false);
    }
  };

  const handleDuplicateTable = async () => {
    if (!duplicateTableName) return;
    setTableActionLoading(true);
    setTableActionError(null);
    try {
      const result = await API.request('/api/tables/duplicate', {
        method: 'POST',
        body: JSON.stringify({
          source: duplicateTableName,
          target: duplicateTarget.trim(),
          include_data: duplicateIncludeData,
        }),
      });
      if (result.type === 'error') throw new Error(result.message || 'Duplicate table failed');
      await refreshTables();
      setDuplicateTableName(null);
      setDuplicateTarget('');
      setDuplicateIncludeData(false);
      showToast('Table duplicated.', 'success');
    } catch (err: any) {
      setTableActionError(err.message || 'Duplicate table failed');
    } finally {
      setTableActionLoading(false);
    }
  };

  const getRowIdColumn = () => tableData?.columns?.[0] || 'id';

  const toggleRowSelection = (rowId: any) => {
    setSelectedRowIds((prev) => (
      prev.includes(rowId) ? prev.filter((id) => id !== rowId) : [...prev, rowId]
    ));
  };

  const handleBulkDelete = async () => {
    if (!selectedTable || selectedRowIds.length === 0) return;
    if (confirmDeleteUpdate && !confirm(`Delete ${selectedRowIds.length} selected rows from "${selectedTable}"?`)) return;
    try {
      const result = await API.request(`/api/tables/${encodeURIComponent(selectedTable)}/rows/bulk`, {
        method: 'DELETE',
        body: JSON.stringify({ ids: selectedRowIds, id_column: getRowIdColumn() }),
      });
      if (result.type === 'error') throw new Error(result.message || 'Bulk delete failed');
      showToast(`Deleted ${selectedRowIds.length} rows.`, 'success');
      loadTableData(selectedTable);
    } catch (err: any) {
      showToast(`Bulk delete failed: ${err.message}`, 'error');
    }
  };

  const handleSortChange = (column: string) => {
    setOffset(0);
    if (sortCol === column) {
      setSortDir((prev) => prev === 'ASC' ? 'DESC' : 'ASC');
    } else {
      setSortCol(column);
      setSortDir('ASC');
    }
  };

  const addFilter = () => {
    const firstColumn = tableData?.columns?.[0] || '';
    if (!firstColumn) return;
    setFilters((prev) => [...prev, { column: firstColumn, operator: '=', value: '' }]);
  };

  const updateFilter = (index: number, updates: Partial<FilterRule>) => {
    setOffset(0);
    setFilters((prev) => prev.map((item, i) => i === index ? { ...item, ...updates } : item));
  };

  const removeFilter = (index: number) => {
    setOffset(0);
    setFilters((prev) => prev.filter((_, i) => i !== index));
  };

  const downloadFile = (content: string, filename: string, type: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const escapeCsv = (value: any) => {
    if (value === null || value === undefined) return '';
    const text = String(value).replace(/"/g, '""');
    return `"${text}"`;
  };

  const sqlValue = (value: any) => {
    if (value === null || value === undefined) return 'NULL';
    if (typeof value === 'number') return String(value);
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    return `'${String(value).replace(/'/g, "''")}'`;
  };

  const handleDataExport = async (format: 'csv' | 'json' | 'sql') => {
    if (!selectedTable) return;
    try {
      const data = await API.getTableData(selectedTable, { limit: 10000, offset: 0 });
      const columns = Array.isArray(data?.columns) ? data.columns : [];
      const rows = Array.isArray(data?.rows) ? data.rows : [];
      if (format === 'json') {
        downloadFile(JSON.stringify(rows, null, 2), `${selectedTable}.json`, 'application/json;charset=utf-8;');
      } else if (format === 'csv') {
        const csv = [
          columns.map(escapeCsv).join(','),
          ...rows.map((row: any) => columns.map((col: string) => escapeCsv(row[col])).join(',')),
        ].join('\n');
        downloadFile(csv, `${selectedTable}.csv`, 'text/csv;charset=utf-8;');
      } else {
        const sql = rows.map((row: any) => {
          const cols = columns.map((col: string) => `"${col}"`).join(', ');
          const vals = columns.map((col: string) => sqlValue(row[col])).join(', ');
          return `INSERT INTO "${selectedTable}" (${cols}) VALUES (${vals});`;
        }).join('\n');
        downloadFile(sql, `${selectedTable}.sql`, 'text/sql;charset=utf-8;');
      }
      setExportMenuOpen(false);
      showToast(`Exported ${selectedTable}.${format}`, 'success');
    } catch (err: any) {
      showToast(`Export failed: ${err.message}`, 'error');
    }
  };

  // --- Backup SQL Generation ---
  const handleExportTable = async (tableName: string) => {
    try {
      showToast(`Generating backup for ${tableName}...`, 'info');
      // Fetch up to 50000 rows
      const data = await API.getTableData(tableName, { limit: 50000, offset: 0 });
      const columns = Array.isArray(data?.columns) ? data.columns : [];
      const rows = Array.isArray(data?.rows) ? data.rows : [];

      if (rows.length === 0) {
        showToast(`Table ${tableName} has no rows to export.`, 'info');
        return;
      }

      let sql = `-- QueryLens SQL Backup\n`;
      sql += `-- Table: ${tableName}\n`;
      sql += `-- Exported on: ${new Date().toISOString()}\n\n`;

      rows.forEach((row: any) => {
        const colsList = columns.map((c: string) => `"${c}"`).join(', ');
        const valsList = columns.map((col: string) => {
          const val = row[col];
          if (val === null || val === undefined) return 'NULL';
          if (typeof val === 'number') return val;
          if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
          const escapedVal = String(val).replace(/'/g, "''");
          return `'${escapedVal}'`;
        }).join(', ');

        sql += `INSERT INTO "${tableName}" (${colsList}) VALUES (${valsList});\n`;
      });

      const blob = new Blob([sql], { type: 'text/sql;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${tableName}_backup_${Date.now()}.sql`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Downloaded backup for ${tableName}.`, 'success');
    } catch (err: any) {
      showToast(`Export failed: ${err.message}`, 'error');
    }
  };

  // Filter tables for sidebar list
  const safeTables = Array.isArray(tables) ? tables : [];
  const filteredTables = safeTables.filter((t) =>
    t.toLowerCase().includes(searchQuery.toLowerCase().trim())
  );

  return (
    <div className="h-full flex flex-col min-h-0 overflow-hidden px-4 pb-4">
      
      {/* Sub-Header / TabBar */}
      <div className="py-2 shrink-0 flex items-center gap-2">
        <TabBar />
        <button
          onClick={() => setGlobalSearchOpen((prev) => !prev)}
          className="ml-auto w-9 h-9 border border-border rounded-md flex items-center justify-center text-text-2 hover:text-text-main hover:bg-zinc-100 transition-colors cursor-pointer"
          title="Search across tables"
        >
          <Search className="w-4 h-4" />
        </button>
      </div>

      {globalSearchOpen && (
        <div className="shrink-0 mb-2 bg-white border border-border rounded-2xl p-4 shadow-xs flex flex-col gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-2" />
            <input
              value={globalSearchQuery}
              onChange={(e) => setGlobalSearchQuery(e.target.value)}
              placeholder="Search across all tables..."
              className="w-full pl-9 pr-3 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main placeholder-text-2 focus:outline-hidden focus:border-rail/30"
              autoFocus
            />
          </div>
          {!globalSearchQuery.trim() ? (
            <div className="text-xs text-text-2">Type to search across all tables</div>
          ) : globalSearchLoading ? (
            <div className="flex items-center gap-2 text-xs text-text-2">
              <Spinner className="w-3.5 h-3.5 border-t-rail" />
              Searching...
            </div>
          ) : Object.keys(globalSearchResults).length === 0 ? (
            <div className="text-xs text-text-2">No matches found</div>
          ) : (
            <div className="max-h-72 overflow-y-auto flex flex-col gap-3">
              {Object.entries(globalSearchResults).map(([table, rows]) => (
                <div key={table} className="flex flex-col gap-1">
                  <h3 className="text-xs font-semibold text-text-main font-mono">{table}</h3>
                  {rows.slice(0, 5).map((row: any, index: number) => (
                    <button
                      key={index}
                      onClick={() => selectSearchResult(table, row)}
                      className="text-left p-2 bg-s2 border border-border rounded-xl text-xs text-text-2 hover:text-text-main hover:bg-zinc-100 transition-colors cursor-pointer font-mono"
                    >
                      {Object.entries(row).slice(0, 4).map(([key, value]) => `${key}: ${String(value)}`).join(' | ')}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!connected ? (
        // Empty State (Disconnected)
        <div className="flex-1 flex flex-col justify-center">
          <div className="flex flex-col items-center justify-center p-8 bg-surface border border-border rounded-2xl text-center max-w-md mx-auto shadow-sm">
            <div className="w-16 h-16 bg-[--color-accent]/10 rounded-2xl flex items-center justify-center mb-6">
              <Database className="w-8 h-8 text-[--color-accent]" />
            </div>
            <h3 className="text-xl font-display font-semibold mb-2">Connect a database to explore tables</h3>
            <p className="text-sm text-[--color-text-muted] max-w-sm mb-6">
              Configure a PostgreSQL connection to display tables list and access schema explorers.
            </p>
            <button
              onClick={openModal}
              className="flex items-center gap-2 px-6 py-3 rounded-full bg-[--color-accent] text-black font-semibold text-sm hover:opacity-90 active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Connect Database
            </button>
          </div>
        </div>
      ) : (
        // Connected Explorer View
        <div className="flex-1 flex gap-4 min-h-0 items-stretch mt-2 overflow-hidden">
          
          {/* Tables Sidebar */}
          <aside className="w-[220px] bg-white border border-border rounded-2xl p-4 flex flex-col gap-4 shrink-0 h-full overflow-y-auto shadow-xs">
            <div className="flex flex-col gap-2">
              <div className="relative">
                <Search className="absolute left-1 top-1/2 -translate-y-1/2 w-4 h-4 text-text-2" />
                <input
                  type="text"
                  placeholder="Search tables..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-7 pr-2 py-1.5 bg-transparent border-none text-sm text-text-main placeholder-text-2 focus:outline-hidden"
                />
              </div>
              <button
                onClick={() => setCreateTableOpen(true)}
                className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-rail text-accent text-xs font-semibold rounded-md hover:opacity-90 active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create New Table
              </button>
            </div>
            
            <div className="flex-grow overflow-y-auto pr-1">
              {loadingTables ? (
                <div className="flex flex-col gap-2 p-2">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <Skeleton key={index} height="34px" className="rounded-lg" />
                  ))}
                </div>
              ) : safeTables.length === 0 ? (
                <div className="text-xs text-[--color-text-muted] p-2">No tables found</div>
              ) : filteredTables.length === 0 ? (
                <div className="text-xs text-[--color-text-muted] p-2">No matching tables</div>
              ) : (
                <ul className="flex flex-col gap-1">
                  {filteredTables.map((t) => (
                    <li key={t} className="relative group">
                      {renamingTable === t ? (
                        <input
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRenameTable(t);
                            if (e.key === 'Escape') setRenamingTable(null);
                          }}
                          className="w-full px-3 py-2 text-sm rounded-lg font-mono bg-zinc-50 border border-border text-text-main focus:outline-hidden focus:border-rail/30"
                          autoFocus
                        />
                      ) : (
                        <button
                          onClick={() => setSelectedTable(t)}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg text-left transition-colors cursor-pointer font-mono
                            ${selectedTable === t
                              ? 'bg-accent text-rail font-semibold'
                              : 'text-text-2 hover:bg-zinc-100 hover:text-text-main'
                            }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <Table className="w-4 h-4 shrink-0" />
                            <span className="truncate">{t}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-sm font-sans font-semibold shrink-0
                              ${selectedTable === t
                                ? 'bg-rail/10 text-rail'
                                : 'bg-zinc-100 text-zinc-500'
                              }`}
                            >
                              {tableRowCounts[t] !== undefined ? tableRowCounts[t] : '—'}
                            </span>
                          </div>
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenActionMenu(openActionMenu === t ? null : t);
                        }}
                        className="absolute right-1 top-1.5 p-1 text-text-2 hover:text-text-main transition-colors cursor-pointer opacity-0 group-hover:opacity-100"
                        title="Table actions"
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>
                      {openActionMenu === t && (
                        <div className="absolute right-0 top-8 z-30 w-36 bg-rail border border-border rounded-xl overflow-hidden shadow-2xl">
                          <button
                            onClick={() => {
                              setRenamingTable(t);
                              setRenameValue(t);
                              setOpenActionMenu(null);
                            }}
                            className="w-full px-3 py-2 flex items-center gap-2 text-xs text-white hover:bg-white/5 transition-colors text-left cursor-pointer border-none bg-transparent font-medium"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-accent" />
                            Rename
                          </button>
                          <button
                            onClick={() => {
                              setDuplicateTableName(t);
                              setDuplicateTarget(`${t}_copy`);
                              setOpenActionMenu(null);
                              setTableActionError(null);
                            }}
                            className="w-full px-3 py-2 flex items-center gap-2 text-xs text-white hover:bg-white/5 transition-colors text-left cursor-pointer border-none bg-transparent font-medium"
                          >
                            <Copy className="w-3.5 h-3.5 text-accent" />
                            Duplicate
                          </button>
                          <button
                            onClick={() => {
                              setDeleteTableName(t);
                              setDeleteTableInput('');
                              setOpenActionMenu(null);
                              setTableActionError(null);
                            }}
                            className="w-full px-3 py-2 flex items-center gap-2 text-xs text-red-400 hover:bg-red-500/10 transition-colors text-left cursor-pointer border-none bg-transparent font-medium"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>

          {/* Main Content Area */}
          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
            <div className="bg-white border border-border rounded-2xl p-6 flex flex-col h-full min-h-0 shadow-xs">
            
            {/* View 1: Table Data Grid (activeTab 0 or 1) */}
            {(activeTab === 0 || activeTab === 1) && (
              <>
                {!selectedTable ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                    <Table className="w-12 h-12 text-[--color-text-muted] mb-4" />
                    <h3 className="font-semibold text-text-main mb-1">Select a table to view data</h3>
                    <p className="text-xs text-[--color-text-muted]">Browse your database tables from the sidebar</p>
                  </div>
                ) : loadingTableData ? (
                  <div className="flex-grow flex flex-col gap-3">
                    <div className="flex items-center justify-between mb-2">
                      <Skeleton width="140px" height="28px" />
                      <Skeleton width="280px" height="32px" />
                    </div>
                    <div className="border border-border rounded-xl overflow-hidden">
                      {Array.from({ length: 9 }).map((_, index) => (
                        <div key={index} className="grid grid-cols-5 gap-4 p-4 border-b border-border last:border-b-0">
                          {Array.from({ length: 5 }).map((__, colIndex) => (
                            <Skeleton key={colIndex} height="16px" />
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : !tableData ? (
                  <div className="flex-grow flex flex-col items-center justify-center text-center p-6 gap-3">
                    <AlertTriangle className="w-12 h-12 text-red-500" />
                    <h3 className="font-semibold text-text-main">Couldn't load table data</h3>
                    <button
                      onClick={() => loadTableData(selectedTable)}
                      className="px-4 py-2 border border-[--color-border-color] rounded-full text-xs text-text-main hover:border-text-main transition-colors cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : tableData.rows.length === 0 ? (
                  <div className="flex-grow flex flex-col items-center justify-center text-center p-6">
                    <DatabaseZap className="w-12 h-12 text-[--color-text-muted] mb-4" />
                    <h3 className="font-semibold text-text-main mb-2">Table "{selectedTable}" is empty</h3>
                    <button
                      onClick={handleAddRow}
                      className="flex items-center gap-1.5 px-4 py-2.5 bg-rail text-accent font-semibold text-xs rounded-md hover:opacity-90 active:scale-95 transition-all cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add First Row
                    </button>
                  </div>
                ) : (
                  // Render Table Data Grid
                  <div className="flex-grow flex flex-col min-h-0">
                    
                    {/* Table Actions Header / Toolbar */}
                    <div className="flex items-center justify-between shrink-0 mb-4 pb-4 border-b border-border gap-4 flex-wrap">
                      {/* Left side: Table Name Badge + Row Count */}
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs font-semibold bg-accent text-rail px-2.5 py-1 rounded-md shrink-0">
                          {selectedTable}
                        </span>
                        <span className="text-xs text-text-2 font-mono shrink-0">
                          {tableData.total || tableData.rows.length} rows
                        </span>
                      </div>

                      {/* Right side: Pagination + Refresh + Add Row */}
                      <div className="flex items-center gap-4 ml-auto">
                        {/* Pagination controls */}
                        <div className="flex items-center gap-2.5 text-xs text-text-2 font-mono">
                          <span>
                            Page {Math.floor(offset / rowsPerPage) + 1} of {Math.ceil((tableData.total || 1) / rowsPerPage)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => setOffset(prev => Math.max(0, prev - rowsPerPage))}
                              disabled={offset === 0}
                              className="px-2.5 py-1 border border-border rounded-md text-[10px] font-semibold text-text-main disabled:opacity-40 disabled:hover:bg-transparent hover:bg-zinc-100 transition-colors cursor-pointer"
                            >
                              Prev
                            </button>
                            <button
                              onClick={() => setOffset(prev => prev + rowsPerPage)}
                              disabled={offset + rowsPerPage >= (tableData.total || 0)}
                              className="px-2.5 py-1 border border-border rounded-md text-[10px] font-semibold text-text-main disabled:opacity-40 disabled:hover:bg-transparent hover:bg-zinc-100 transition-colors cursor-pointer"
                            >
                              Next
                            </button>
                          </div>
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center gap-1.5">
                          {selectedRowIds.length > 0 && (
                            <button
                              onClick={handleBulkDelete}
                              className="flex items-center gap-1.5 px-3 py-1.5 border border-danger/30 text-danger text-xs font-semibold rounded-md hover:bg-danger/10 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete Selected ({selectedRowIds.length})
                            </button>
                          )}
                          <select
                            value={sortCol}
                            onChange={(e) => handleSortChange(e.target.value)}
                            className="px-3 py-1.5 border border-border hover:border-rail rounded-md text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer"
                          >
                            <option value="" className="bg-surface text-text-main">Sort by</option>
                            {tableData.columns.map((col) => (
                              <option key={col} value={col} className="bg-surface text-text-main">
                                {col}{sortCol === col ? ` ${sortDir}` : ''}
                              </option>
                            ))}
                          </select>
                          <button
                            onClick={() => {
                              setFilterOpen((prev) => !prev);
                              if (!filterOpen && filters.length === 0) addFilter();
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-md text-xs font-semibold text-text-main hover:bg-zinc-100 transition-colors cursor-pointer"
                          >
                            <Filter className="w-3.5 h-3.5" />
                            Filter
                          </button>
                          <button
                            onClick={() => setEditStructureOpen(true)}
                            className="flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-md text-xs font-semibold text-text-main hover:bg-zinc-100 transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Edit Structure
                          </button>
                          <button
                            onClick={() => setImportOpen(true)}
                            className="flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-md text-xs font-semibold text-text-main hover:bg-zinc-100 transition-colors cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            Import
                          </button>
                          <div className="relative">
                            <button
                              onClick={() => setExportMenuOpen((prev) => !prev)}
                              className="flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-md text-xs font-semibold text-text-main hover:bg-zinc-100 transition-colors cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Export
                            </button>
                            {exportMenuOpen && (
                              <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-28 bg-rail border border-border rounded-xl overflow-hidden shadow-2xl">
                                {(['csv', 'json', 'sql'] as const).map((format) => (
                                  <button
                                    key={format}
                                    onClick={() => handleDataExport(format)}
                                    className="w-full px-3 py-2 text-xs text-white hover:bg-white/5 transition-colors text-left cursor-pointer border-none bg-transparent font-medium uppercase"
                                  >
                                    {format}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => loadTableData(selectedTable, offset)}
                            className="w-8 h-8 border border-border rounded-md flex items-center justify-center text-text-2 hover:text-text-main hover:bg-zinc-100 transition-colors cursor-pointer"
                            title="Refresh"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={handleAddRow}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-rail text-accent text-xs font-semibold rounded-md hover:opacity-90 active:scale-95 transition-all cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Row
                          </button>
                        </div>
                      </div>
                    </div>

                    {filterOpen && (
                      <div className="mb-4 p-3 bg-s2 border border-border rounded-xl flex flex-col gap-2 shrink-0">
                        {filters.length === 0 ? (
                          <div className="text-xs text-text-2">No filters added.</div>
                        ) : (
                          filters.map((filter, index) => (
                            <div key={index} className="grid grid-cols-1 md:grid-cols-[1fr_120px_1fr_auto] gap-2">
                              <select
                                value={filter.column}
                                onChange={(e) => updateFilter(index, { column: e.target.value })}
                                className="px-3 py-1.5 border border-border hover:border-rail rounded-md text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer"
                              >
                                {tableData.columns.map((col) => (
                                  <option key={col} value={col} className="bg-surface text-text-main">{col}</option>
                                ))}
                              </select>
                              <select
                                value={filter.operator}
                                onChange={(e) => updateFilter(index, { operator: e.target.value })}
                                className="px-3 py-1.5 border border-border hover:border-rail rounded-md text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer"
                              >
                                {['=', '!=', '>', '<', 'LIKE', 'IS NULL', 'IS NOT NULL'].map((op) => (
                                  <option key={op} value={op} className="bg-surface text-text-main">{op}</option>
                                ))}
                              </select>
                              <input
                                value={filter.value}
                                onChange={(e) => updateFilter(index, { value: e.target.value })}
                                disabled={filter.operator === 'IS NULL' || filter.operator === 'IS NOT NULL'}
                                className="px-3 py-1.5 bg-zinc-50 border border-border rounded-md text-xs text-text-main focus:outline-hidden focus:border-rail/30 font-mono disabled:opacity-50"
                              />
                              <button
                                onClick={() => removeFilter(index)}
                                className="p-2 text-text-2 hover:text-text-main transition-colors cursor-pointer"
                                title="Remove filter"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))
                        )}
                        <button
                          onClick={addFilter}
                          className="flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-md text-xs font-semibold text-text-main hover:bg-zinc-100 transition-colors cursor-pointer w-fit"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add Filter
                        </button>
                      </div>
                    )}

                    {/* Data Grid Table Wrapper */}
                    <div className="flex-grow overflow-x-auto overflow-y-auto border border-border rounded-xl bg-transparent">
                      <table className="w-full border-collapse text-left text-sm text-text-2">
                        <thead className="bg-s2 text-xs font-semibold text-text-2 uppercase tracking-wider sticky top-0 z-10 border-b border-border font-mono">
                          <tr>
                            <th className="px-5 py-3 w-10">
                              <input
                                type="checkbox"
                                checked={tableData.rows.length > 0 && selectedRowIds.length === tableData.rows.length}
                                onChange={(e) => {
                                  const idCol = getRowIdColumn();
                                  setSelectedRowIds(e.target.checked ? tableData.rows.map((row: any) => row[idCol]) : []);
                                }}
                                className="w-4 h-4 cursor-pointer accent-accent"
                              />
                            </th>
                            {tableData.columns.map((col) => (
                              <th key={col} className="px-5 py-3 font-mono">
                                <button
                                  onClick={() => handleSortChange(col)}
                                  className="flex items-center gap-1 text-left cursor-pointer hover:text-text-main"
                                >
                                  {col}
                                  <ArrowUpDown className="w-3 h-3" />
                                </button>
                              </th>
                            ))}
                            <th className="px-5 py-3 text-right w-24">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border bg-transparent">
                          {tableData.rows.map((row, index) => {
                            const rowId = row[getRowIdColumn()];
                            const isHighlighted = highlightedSearchRow && JSON.stringify(row) === JSON.stringify(highlightedSearchRow);
                            return (
                              <tr key={index} className={`hover:bg-s2 transition-colors group ${isHighlighted ? 'bg-accent/15' : ''}`}>
                                <td className="px-5 py-3">
                                  <input
                                    type="checkbox"
                                    checked={selectedRowIds.includes(rowId)}
                                    onChange={() => toggleRowSelection(rowId)}
                                    className="w-4 h-4 cursor-pointer accent-accent"
                                  />
                                </td>
                                {tableData.columns.map((col) => (
                                  <td key={col} className="px-5 py-3 text-text-main font-mono break-all max-w-[200px]">
                                    {formatValue(row[col])}
                                  </td>
                                ))}
                                <td className="px-5 py-3 text-right space-x-2 shrink-0">
                                  <button
                                    onClick={() => handleEditRow(row)}
                                    className="p-1 text-text-2 hover:text-text-main transition-colors cursor-pointer inline-block opacity-0 group-hover:opacity-100"
                                    title="Edit Row"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteRow(row)}
                                    className="p-1 text-danger hover:text-red-600 transition-colors cursor-pointer inline-block opacity-0 group-hover:opacity-100"
                                    title="Delete Row"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                  </div>
                )}
              </>
            )}

            {/* View 2: Schema (activeTab 2) */}
            {activeTab === 2 && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center justify-between border-b border-border pb-4 mb-4 shrink-0">
                  <div className="flex items-center gap-2">
                    <Database className="w-5 h-5 text-accent" />
                    <h2 className="text-xl font-semibold text-text-main">Database Schema</h2>
                  </div>
                  <button
                    onClick={fetchSchema}
                    className="w-9 h-9 border border-border rounded-md flex items-center justify-center text-text-2 hover:text-text-main hover:bg-zinc-100 transition-colors cursor-pointer"
                    title="Refresh Schema"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>

                {loadingSchemaData ? (
                  <div className="flex-grow grid grid-cols-1 md:grid-cols-2 gap-4">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <div key={index} className="bg-s2 border border-border rounded-xl p-5">
                        <Skeleton width="45%" height="18px" className="mb-4" />
                        <div className="flex flex-col gap-2">
                          {Array.from({ length: 5 }).map((__, rowIndex) => (
                            <Skeleton key={rowIndex} height="14px" />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : !schemaData || Object.keys(schemaData).length === 0 ? (
                  <div className="flex-grow flex flex-col items-center justify-center text-center p-6">
                    <AlertTriangle className="w-12 h-12 text-text-2 mb-4" />
                    <h3 className="font-semibold text-text-main">No Schema Data Available</h3>
                  </div>
                ) : (
                  <div className="flex-grow overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 pr-1">
                    {Object.keys(schemaData).sort().map((table) => (
                      <div key={table} className="bg-s2 border border-border rounded-xl p-5 flex flex-col gap-3">
                        <h3 className="font-semibold text-sm text-text-main pb-2 border-b border-border font-mono">{table}</h3>
                        <div className="flex flex-col gap-1.5 max-h-[200px] overflow-y-auto pr-1">
                          {(schemaData[table] || []).map((col: any) => (
                            <div key={col.column_name} className="flex justify-between items-center text-xs font-mono">
                              <span className="text-text-main">{col.column_name}</span>
                              <span className="text-text-2">{col.data_type}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* View 3: Relationships (activeTab 3) */}
            {activeTab === 3 && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center justify-between border-b border-border pb-4 mb-4 shrink-0">
                  <div className="flex items-center gap-2">
                    <GitFork className="w-5 h-5 text-accent" />
                    <h2 className="text-xl font-semibold text-text-main">Table Relationships</h2>
                  </div>
                  <button
                    onClick={openRelationshipForm}
                    disabled={dbType === 'sqlite' || dbType === 'mongodb'}
                    title={dbType === 'sqlite' ? 'SQLite does not support adding foreign keys to existing tables' : undefined}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-rail text-accent text-xs font-semibold rounded-md hover:opacity-90 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Relationship
                  </button>
                </div>

                {loadingRelationships ? (
                  <div className="flex-grow grid grid-cols-1 md:grid-cols-3 gap-4">
                    {Array.from({ length: 6 }).map((_, index) => (
                      <Skeleton key={index} height="180px" className="rounded-xl" />
                    ))}
                  </div>
                ) : (
                  <div className="flex-grow overflow-y-auto flex flex-col gap-4 pr-1">
                    {dbType === 'sqlite' && (
                      <div className="text-xs text-text-2 p-3 bg-s2 border border-border rounded-xl" title="SQLite does not support adding foreign keys to existing tables">
                        SQLite foreign keys are read-only here.
                      </div>
                    )}
                    {relationshipFormOpen && (
                      <div className="p-4 bg-s2 border border-border rounded-xl flex flex-col gap-3">
                        {relationshipError && <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl font-mono leading-normal">{relationshipError}</div>}
                        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                          <select value={relationshipForm.table} onChange={(e) => updateRelationshipForm({ table: e.target.value })} className="px-3 py-2 border border-border hover:border-rail rounded-xl text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer">
                            {tables.map((table) => <option key={table} value={table} className="bg-surface text-text-main">{table}</option>)}
                          </select>
                          <select value={relationshipForm.column} onChange={(e) => updateRelationshipForm({ column: e.target.value })} className="px-3 py-2 border border-border hover:border-rail rounded-xl text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer">
                            {(relationshipColumns[relationshipForm.table] || []).map((col) => <option key={col} value={col} className="bg-surface text-text-main">{col}</option>)}
                          </select>
                          <select value={relationshipForm.ref_table} onChange={(e) => updateRelationshipForm({ ref_table: e.target.value })} className="px-3 py-2 border border-border hover:border-rail rounded-xl text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer">
                            {tables.map((table) => <option key={table} value={table} className="bg-surface text-text-main">{table}</option>)}
                          </select>
                          <select value={relationshipForm.ref_column} onChange={(e) => updateRelationshipForm({ ref_column: e.target.value })} className="px-3 py-2 border border-border hover:border-rail rounded-xl text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer">
                            {(relationshipColumns[relationshipForm.ref_table] || []).map((col) => <option key={col} value={col} className="bg-surface text-text-main">{col}</option>)}
                          </select>
                          <input value={relationshipForm.constraint_name} onChange={(e) => updateRelationshipForm({ constraint_name: e.target.value })} className="px-3 py-2 bg-zinc-50 border border-border rounded-xl text-xs text-text-main focus:outline-hidden focus:border-rail/30 font-mono" />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button onClick={() => setRelationshipFormOpen(false)} className="px-4 py-2 border border-border rounded-full text-xs font-semibold text-text-2 hover:text-text-main transition-colors cursor-pointer">Cancel</button>
                          <button onClick={handleAddRelationship} disabled={relationshipSaving} className="px-4 py-2 bg-accent text-rail font-semibold text-xs rounded-full hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 cursor-pointer">
                            {relationshipSaving ? <span className="inline-flex items-center gap-2"><Spinner className="w-3.5 h-3.5 border-t-rail" /> Saving...</span> : 'Save'}
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="relative min-h-[280px] bg-s2 border border-border rounded-xl p-4 overflow-hidden">
                      <svg className="absolute inset-0 w-full h-full pointer-events-none">
                        {(relationships || []).map((rel: any, index: number) => (
                          <line
                            key={index}
                            x1={`${18 + (tables.indexOf(rel.from_table) % 3) * 32}%`}
                            y1={`${24 + Math.floor(tables.indexOf(rel.from_table) / 3) * 30}%`}
                            x2={`${18 + (tables.indexOf(rel.to_table) % 3) * 32}%`}
                            y2={`${24 + Math.floor(tables.indexOf(rel.to_table) / 3) * 30}%`}
                            stroke="currentColor"
                            className="text-accent"
                            strokeWidth="2"
                            markerEnd="url(#arrow)"
                          />
                        ))}
                        <defs>
                          <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
                            <path d="M0,0 L0,6 L7,3 z" fill="currentColor" className="text-accent" />
                          </marker>
                        </defs>
                      </svg>
                      <div className="relative grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {tables.map((table) => (
                          <div key={table} className="bg-white border border-border rounded-xl overflow-hidden shadow-xs">
                            <div className="px-3 py-2 bg-rail text-white text-xs font-semibold font-mono">{table}</div>
                            <div className="p-2 flex flex-col gap-1">
                              {(relationshipColumns[table] || []).map((col) => {
                                const highlighted = (relationships || []).some((rel: any) =>
                                  (rel.from_table === table && rel.from_column === col) || (rel.to_table === table && rel.to_column === col)
                                );
                                return <div key={col} className={`px-2 py-1 rounded-md text-xs font-mono ${highlighted ? 'bg-accent/15 text-rail' : 'text-text-2'}`}>{col}</div>;
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    {!relationships || relationships.length === 0 ? (
                      <div className="text-center text-xs text-text-2 p-6 bg-s2 border border-border rounded-xl">No relationships found.</div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {relationships.map((rel: any, index: number) => (
                          <div key={index} className="flex items-center justify-between gap-3 p-4 bg-s2 border border-border rounded-xl text-sm font-mono text-text-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <Link2 className="w-4 h-4 text-accent shrink-0" />
                              <span className="text-text-main font-semibold">{rel.from_table}</span>.
                              <span>{rel.from_column}</span>
                              <span className="px-2 py-0.5 bg-zinc-200/50 border border-zinc-300 text-[10px] rounded-sm">to</span>
                              <span className="text-text-main font-semibold">{rel.to_table}</span>.
                              <span>{rel.to_column}</span>
                            </div>
                            <button onClick={() => handleDropRelationship(rel)} disabled={dbType === 'sqlite'} className="p-2 text-danger hover:text-red-600 transition-colors cursor-pointer disabled:opacity-40" title={dbType === 'sqlite' ? 'SQLite does not support dropping foreign keys with ALTER TABLE' : 'Delete relationship'}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* View 4: Indexes (activeTab 4) */}
            {activeTab === 4 && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center justify-between border-b border-border pb-4 mb-4 shrink-0">
                  <div className="flex items-center gap-2">
                    <DatabaseZap className="w-5 h-5 text-accent" />
                    <h2 className="text-xl font-semibold text-text-main">Indexes</h2>
                  </div>
                  <button
                    onClick={fetchIndexes}
                    disabled={!selectedTable}
                    className="w-9 h-9 border border-border rounded-md flex items-center justify-center text-text-2 hover:text-text-main hover:bg-zinc-100 transition-colors cursor-pointer disabled:opacity-40"
                    title="Refresh Indexes"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>

                {!selectedTable ? (
                  <div className="flex-grow flex flex-col items-center justify-center text-center p-6">
                    <Table className="w-12 h-12 text-text-2 mb-4" />
                    <h3 className="font-semibold text-text-main">Select a table to view indexes</h3>
                  </div>
                ) : dbType === 'mongodb' ? (
                  <div className="flex-grow flex flex-col items-center justify-center text-center p-6">
                    <AlertTriangle className="w-12 h-12 text-text-2 mb-4" />
                    <h3 className="font-semibold text-text-main">Not available for MongoDB</h3>
                  </div>
                ) : (
                  <div className="flex-grow flex flex-col gap-4 min-h-0">
                    {indexesError && (
                      <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl font-mono leading-normal">
                        {indexesError}
                      </div>
                    )}
                    <div className="p-4 bg-s2 border border-border rounded-xl flex flex-col gap-3 shrink-0">
                      <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-2">
                        <input
                          value={indexName}
                          onChange={(e) => setIndexName(e.target.value)}
                          placeholder="Index name"
                          className="px-3 py-2 bg-zinc-50 border border-border rounded-xl text-xs text-text-main focus:outline-hidden focus:border-rail/30 font-mono"
                        />
                        <select
                          multiple
                          value={indexColumns}
                          onChange={(e) => setIndexColumns(Array.from(e.target.selectedOptions).map((option) => option.value))}
                          className="px-3 py-2 border border-border hover:border-rail rounded-xl text-xs font-semibold text-text-main bg-transparent focus:outline-hidden cursor-pointer"
                        >
                          {indexAvailableColumns.map((col) => (
                            <option key={col} value={col} className="bg-surface text-text-main">{col}</option>
                          ))}
                        </select>
                        <button
                          onClick={handleCreateIndex}
                          disabled={indexSubmitting || !indexName.trim() || indexColumns.length === 0}
                          className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-rail text-accent text-xs font-semibold rounded-md hover:opacity-90 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                        >
                          {indexSubmitting ? <Spinner className="w-3.5 h-3.5 border-t-accent" /> : <Plus className="w-3.5 h-3.5" />}
                          {indexSubmitting ? 'Creating...' : 'Create Index'}
                        </button>
                      </div>
                      <label className="flex items-center gap-2 text-xs text-text-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={indexUnique}
                          onChange={(e) => setIndexUnique(e.target.checked)}
                          className="w-4 h-4 cursor-pointer accent-accent"
                        />
                        Unique
                      </label>
                    </div>

                    {loadingIndexes ? (
                      <div className="flex-grow flex flex-col gap-2">
                        {Array.from({ length: 5 }).map((_, index) => (
                          <Skeleton key={index} height="72px" className="rounded-xl" />
                        ))}
                      </div>
                    ) : indexes.length === 0 ? (
                      <div className="flex-grow flex flex-col items-center justify-center text-center p-6">
                        <DatabaseZap className="w-12 h-12 text-text-2 mb-4" />
                        <h3 className="font-semibold text-text-main">No indexes found</h3>
                      </div>
                    ) : (
                      <div className="flex-grow overflow-y-auto flex flex-col gap-2 pr-1">
                        {indexes.map((idx) => (
                          <div key={idx.name} className="p-4 bg-s2 border border-border rounded-xl flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="font-mono text-sm font-semibold text-text-main truncate">{idx.name}</h3>
                              <p className="text-xs text-text-2 font-mono truncate">{(idx.columns || []).join(', ') || '—'}</p>
                              <span className="text-[10px] text-text-2">{idx.unique ? 'unique' : 'not unique'}</span>
                            </div>
                            <button
                              onClick={() => handleDropIndex(idx.name)}
                              className="p-2 text-danger hover:text-red-600 transition-colors cursor-pointer"
                              title="Delete index"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* View 5: Stats (activeTab 5) */}
            {activeTab === 5 && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center justify-between border-b border-border pb-4 mb-4 shrink-0">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-accent" />
                    <h2 className="text-xl font-semibold text-text-main">Database Stats</h2>
                  </div>
                  <button
                    onClick={fetchStats}
                    className="w-9 h-9 border border-border rounded-md flex items-center justify-center text-text-2 hover:text-text-main hover:bg-zinc-100 transition-colors cursor-pointer"
                    title="Refresh Stats"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>

                {statsError ? (
                  <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl font-mono leading-normal">
                    {statsError}
                  </div>
                ) : loadingStats ? (
                  <div className="flex-grow flex flex-col gap-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      {Array.from({ length: 4 }).map((_, index) => (
                        <Skeleton key={index} height="86px" className="rounded-xl" />
                      ))}
                    </div>
                    <Skeleton height="260px" className="rounded-xl" />
                  </div>
                ) : !statsData ? (
                  <div className="flex-grow flex flex-col items-center justify-center text-center p-6">
                    <AlertTriangle className="w-12 h-12 text-text-2 mb-4" />
                    <h3 className="font-semibold text-text-main">No stats available</h3>
                  </div>
                ) : (
                  <div className="flex-grow overflow-y-auto flex flex-col gap-4 pr-1">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      {[
                        ['Tables', statsData.total_tables],
                        ['Rows', statsData.total_rows],
                        ['Database size', statsData.database_size],
                        ['Engine', statsData.postgres_version || dbType || '—'],
                      ].map(([label, value]) => (
                        <div key={label} className="bg-s2 border border-border rounded-xl p-4">
                          <span className="text-xs text-text-2">{label}</span>
                          <p className="text-sm font-semibold text-text-main font-mono mt-1 break-all">{value || '—'}</p>
                        </div>
                      ))}
                    </div>
                    <div className="border border-border rounded-xl overflow-hidden">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-s2 text-xs text-text-2 uppercase font-mono">
                          <tr>
                            <th className="px-4 py-3">Table</th>
                            <th className="px-4 py-3">Rows</th>
                            <th className="px-4 py-3">Size</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {tables.length === 0 ? (
                            <tr>
                              <td colSpan={3} className="px-4 py-6 text-center text-xs text-text-2">No tables found.</td>
                            </tr>
                          ) : (
                            tables.map((table) => {
                              const size = tableSizes.find((item) => item.table_name === table);
                              return (
                                <tr key={table}>
                                  <td className="px-4 py-3 font-mono text-text-main">{table}</td>
                                  <td className="px-4 py-3 font-mono text-text-2">{tableRowCounts[table] ?? '—'}</td>
                                  <td className="px-4 py-3 font-mono text-text-2">{size?.display_size || '—'}</td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* View 6: Backups (activeTab 6) */}
            {activeTab === 6 && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex flex-col border-b border-border pb-4 mb-4 shrink-0">
                  <div className="flex items-center gap-2">
                    <Download className="w-5 h-5 text-accent" />
                    <h2 className="text-xl font-semibold text-text-main">Backups</h2>
                  </div>
                  <span className="text-xs text-text-2 mt-1">Create, restore, and manage database backups</span>
                </div>

                <div className="flex-grow overflow-y-auto pr-1 flex flex-col gap-4">
                  {backupError && <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl font-mono leading-normal">{backupError}</div>}
                  <div className="bg-s2 border border-border rounded-xl p-5 flex items-center justify-between gap-4">
                    <div>
                      <h3 className="font-semibold text-text-main">Create Backup</h3>
                      <p className="text-xs text-text-2 mt-1">Create a snapshot using the active database connection.</p>
                    </div>
                    <button
                      onClick={handleCreateBackup}
                      disabled={backupCreating}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-rail text-accent text-xs font-semibold rounded-md hover:opacity-90 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                    >
                      {backupCreating ? <Spinner className="w-3.5 h-3.5 border-t-accent" /> : <Download className="w-3.5 h-3.5" />}
                      {backupCreating ? 'Creating backup...' : 'Create Backup Now'}
                    </button>
                  </div>

                  <div className="bg-s2 border border-border rounded-xl p-5 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-text-main">Backup History</h3>
                      <button onClick={fetchBackups} className="w-8 h-8 border border-border rounded-md flex items-center justify-center text-text-2 hover:text-text-main hover:bg-zinc-100 transition-colors cursor-pointer">
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {loadingBackups ? (
                      <div className="flex items-center gap-2 text-xs text-text-2"><Spinner className="w-3.5 h-3.5 border-t-rail" /> Loading backups...</div>
                    ) : backups.length === 0 ? (
                      <div className="text-xs text-text-2">No backups found.</div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {backups.map((backup) => (
                          <div key={backup.filename} className="flex items-center justify-between gap-3 p-3 bg-white border border-border rounded-xl">
                            <div className="min-w-0">
                              <h4 className="text-sm font-semibold text-text-main font-mono truncate">{backup.filename}</h4>
                              <p className="text-xs text-text-2">{backup.size} bytes · {backup.created_at}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button onClick={() => setRestoreBackupItem(backup)} className="px-3 py-1.5 border border-border rounded-md text-xs font-semibold text-text-main hover:bg-zinc-100 transition-colors cursor-pointer">Restore</button>
                              <button onClick={() => handleDeleteBackup(backup)} className="px-3 py-1.5 border border-danger/30 text-danger rounded-md text-xs font-semibold hover:bg-danger/10 transition-colors cursor-pointer">Delete</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-s2 border border-border rounded-xl p-5 flex flex-col gap-3">
                    <h3 className="font-semibold text-text-main">Restore from File</h3>
                    <input
                      type="file"
                      accept=".sql,.db"
                      onChange={(e) => setRestoreFile(e.target.files?.[0] || null)}
                      className="px-4 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main focus:outline-hidden focus:border-rail/30"
                    />
                    <button
                      onClick={async () => {
                        if (!restoreFile) return;
                        setRestoreLoading(true);
                        setRestoreMessage(null);
                        const buffer = await restoreFile.arrayBuffer();
                        const bytes = new Uint8Array(buffer);
                        let binary = '';
                        bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
                        try {
                          const result = await API.request('/api/backups/restore', {
                            method: 'POST',
                            body: JSON.stringify({
                              engine: dbType,
                              filename: restoreFile.name,
                              content_base64: btoa(binary),
                              connection_info: { database },
                            }),
                          });
                          setRestoreMessage(result.message || 'Restore complete.');
                        } catch (err: any) {
                          setRestoreMessage(err.message || 'Restore failed.');
                        } finally {
                          setRestoreLoading(false);
                        }
                      }}
                      disabled={!restoreFile || restoreLoading}
                      className="flex items-center justify-center gap-2 w-fit px-4 py-2 bg-rail text-accent text-xs font-semibold rounded-md hover:opacity-90 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                    >
                      {restoreLoading ? <Spinner className="w-3.5 h-3.5 border-t-accent" /> : <Upload className="w-3.5 h-3.5" />}
                      {restoreLoading ? 'Restoring...' : 'Upload and Restore'}
                    </button>
                    {restoreLoading && <div className="h-2 bg-zinc-100 rounded-full overflow-hidden"><div className="h-full w-1/2 bg-accent" /></div>}
                    {restoreMessage && <div className="text-xs text-text-main p-3 bg-white border border-border rounded-xl">{restoreMessage}</div>}
                  </div>
                </div>
              </div>
            )}

            </div>
          </div>
        </div>
      )}

      {/* RowFormModal for Add/Edit operations */}
      <RowFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={modalTitle}
        columns={modalColumns}
        columnSchema={modalColumnSchema}
        initialValues={modalInitialValues}
        pkColumn={modalPkCol}
        submitLabel={modalSubmitLabel}
        onSubmit={modalSubmitHandler}
      />

      <CreateTableModal
        isOpen={createTableOpen}
        onClose={() => setCreateTableOpen(false)}
        onCreated={handleCreateTableDone}
      />

      {selectedTable && (
        <EditStructureModal
          tableName={selectedTable}
          isOpen={editStructureOpen}
          onClose={() => setEditStructureOpen(false)}
          onSaved={handleStructureSaved}
        />
      )}

      {selectedTable && tableData && (
        <ImportModal
          tableName={selectedTable}
          tableColumns={tableData.columns}
          isOpen={importOpen}
          onClose={() => setImportOpen(false)}
          onImported={async () => loadTableData(selectedTable)}
        />
      )}

      {deleteTableName && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-surface border border-border rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-[modalFadeIn_0.2s_ease-out]">
            <div className="p-5 border-b border-border flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-danger" />
              <h2 className="text-lg font-semibold text-text-main">Delete Table</h2>
            </div>
            <div className="p-5 flex flex-col gap-4">
              <p className="text-sm text-text-2">This action is permanent and cannot be undone.</p>
              <input
                value={deleteTableInput}
                onChange={(e) => setDeleteTableInput(e.target.value)}
                placeholder={`Type "Drop ${deleteTableName}" to confirm`}
                className="w-full px-3.5 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main placeholder-text-2 focus:outline-hidden focus:border-rail/30"
              />
              {tableActionError && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl font-mono leading-normal">
                  {tableActionError}
                </div>
              )}
            </div>
            <div className="p-5 border-t border-border flex items-center justify-end gap-3">
              <button
                onClick={() => setDeleteTableName(null)}
                disabled={tableActionLoading}
                className="px-4 py-2 rounded-full border border-border text-text-main hover:border-rail text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteTable}
                disabled={deleteTableInput !== `Drop ${deleteTableName}` || tableActionLoading}
                className="px-4 py-2 rounded-full border border-danger/30 text-danger hover:bg-danger/10 text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
              >
                {tableActionLoading ? <span className="inline-flex items-center gap-2"><Spinner className="w-3.5 h-3.5 border-t-danger" /> Deleting...</span> : 'Delete Table'}
              </button>
            </div>
          </div>
        </div>
      )}

      {duplicateTableName && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-surface border border-border rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-[modalFadeIn_0.2s_ease-out]">
            <div className="p-5 border-b border-border flex items-center gap-3">
              <Copy className="w-5 h-5 text-accent" />
              <h2 className="text-lg font-semibold text-text-main">Duplicate Table</h2>
            </div>
            <div className="p-5 flex flex-col gap-4">
              <input
                value={duplicateTarget}
                onChange={(e) => setDuplicateTarget(e.target.value)}
                placeholder="Target table name"
                className="w-full px-3.5 py-2.5 bg-zinc-50 border border-border rounded-xl text-sm text-text-main placeholder-text-2 focus:outline-hidden focus:border-rail/30 font-mono"
              />
              <div className="flex flex-col gap-2 text-sm text-text-main">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    checked={!duplicateIncludeData}
                    onChange={() => setDuplicateIncludeData(false)}
                    className="w-4 h-4 cursor-pointer accent-accent"
                  />
                  Structure only
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    checked={duplicateIncludeData}
                    onChange={() => setDuplicateIncludeData(true)}
                    className="w-4 h-4 cursor-pointer accent-accent"
                  />
                  Structure + Data
                </label>
              </div>
              {tableActionError && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl font-mono leading-normal">
                  {tableActionError}
                </div>
              )}
            </div>
            <div className="p-5 border-t border-border flex items-center justify-end gap-3">
              <button
                onClick={() => setDuplicateTableName(null)}
                disabled={tableActionLoading}
                className="px-4 py-2 rounded-full border border-border text-text-main hover:border-rail text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDuplicateTable}
                disabled={!duplicateTarget.trim() || tableActionLoading}
                className="px-4 py-2 rounded-full bg-accent text-rail font-semibold text-xs hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 cursor-pointer"
              >
                {tableActionLoading ? <span className="inline-flex items-center gap-2"><Spinner className="w-3.5 h-3.5 border-t-rail" /> Duplicating...</span> : 'Duplicate Table'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
