'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play, AlignLeft, Trash2, Download, History,
  ChevronDown, ChevronUp, AlertCircle, CheckCircle, Terminal,
  Maximize2, X, Save
} from 'lucide-react';
import { useQueryStore, useSettingsStore, useExplorerStore } from '@/lib/store';
import { useToast } from '@/components/ui/Toast';
import { API, QueryResult } from '@/lib/api';
import { Spinner } from '@/components/ui/Spinner';
import { Skeleton } from '@/components/ui/Skeleton';

const LINE_HEIGHT = 24;
const EDITOR_PADDING_TOP = 16;
const HISTORY_KEY = 'querylens_query_history';
const SAVED_QUERIES_KEY = 'querylens_saved_queries';

const SQL_KEYWORDS = [
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'UPDATE', 'DELETE',
  'CREATE', 'DROP', 'ALTER', 'TABLE', 'INDEX', 'JOIN', 'INNER', 'LEFT',
  'RIGHT', 'ON', 'GROUP', 'ORDER', 'BY', 'HAVING', 'LIMIT', 'OFFSET',
  'COUNT', 'SUM', 'AVG', 'MAX', 'MIN', 'DISTINCT', 'AS', 'AND', 'OR',
  'NOT', 'NULL', 'IS', 'IN', 'LIKE', 'BETWEEN', 'EXISTS'
];

const SQL_TEMPLATES = [
  {
    id: 'select',
    label: 'SELECT template',
    sql: `SELECT column1, column2
FROM table_name
WHERE condition
ORDER BY column1 ASC
LIMIT 100;`
  },
  {
    id: 'insert',
    label: 'INSERT template',
    sql: `INSERT INTO table_name (column1, column2)
VALUES ('value1', 'value2');`
  },
  {
    id: 'update',
    label: 'UPDATE template',
    sql: `UPDATE table_name
SET column1 = 'value'
WHERE id = 1;`
  },
  {
    id: 'delete',
    label: 'DELETE template',
    sql: `DELETE FROM table_name
WHERE id = 1;`
  },
  {
    id: 'create_table',
    label: 'CREATE TABLE template',
    sql: `CREATE TABLE table_name (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);`
  },
  {
    id: 'join',
    label: 'JOIN template',
    sql: `SELECT a.id, a.name, b.value
FROM table_a a
INNER JOIN table_b b ON a.id = b.table_a_id
WHERE a.id > 0;`
  },
  {
    id: 'aggregate',
    label: 'AGGREGATE template',
    sql: `SELECT column1, COUNT(*), AVG(column2)
FROM table_name
GROUP BY column1
HAVING COUNT(*) > 1;`
  }
];

interface HistoryEntry {
  sql: string;
  executed_at: string;
  duration_ms: number;
  row_count: number;
  status: 'success' | 'error';
  error_message?: string;
}

interface SavedQuery {
  id: string;
  name: string;
  sql: string;
  created_at: string;
}

interface ResultSet {
  sql: string;
  result: QueryResult | null;
  duration_ms: number;
  status: 'success' | 'error';
  error_message?: string;
}

interface Suggestion {
  label: string;
  type: 'keyword' | 'table' | 'column';
  replacement: string;
}

function safeLoad<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined') return fallback;
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeSave<T>(key: string, value: T) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Storage can throw in private browsing; the editor should keep working.
  }
}

function splitSqlStatements(sql: string) {
  const statements: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < sql.length; i += 1) {
    const char = sql[i];
    const prev = sql[i - 1];

    if (char === "'" && !inDouble && prev !== '\\') inSingle = !inSingle;
    if (char === '"' && !inSingle && prev !== '\\') inDouble = !inDouble;

    if (char === ';' && !inSingle && !inDouble) {
      if (current.trim()) statements.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  if (current.trim()) statements.push(current.trim());
  return statements;
}

function getCurrentWord(sql: string, cursor: number) {
  const beforeCursor = sql.slice(0, cursor);
  const match = beforeCursor.match(/[A-Za-z_][A-Za-z0-9_]*$/);
  return match ? match[0] : '';
}

function getDotContext(sql: string, cursor: number) {
  const beforeCursor = sql.slice(0, cursor);
  return beforeCursor.match(/([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)?$/);
}

function inferColumnType(rows: any[], column: string) {
  const value = rows.find((row) => row[column] !== null && row[column] !== undefined)?.[column];
  if (value === undefined) return 'null';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value)) && /\d{4}-\d{2}-\d{2}/.test(value)) return 'date';
  return 'string';
}

function formatRelativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const seconds = Math.max(1, Math.floor(diff / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function truncateSql(sql: string, length = 60) {
  const singleLine = sql.replace(/\s+/g, ' ').trim();
  return singleLine.length > length ? `${singleLine.slice(0, length)}...` : singleLine;
}

export default function QueryConsole() {
  const { showToast } = useToast();
  const { queryTimeout } = useSettingsStore();
  const { tables } = useExplorerStore();
  const {
    currentQuery, lastResults, executionTime, rowCount, affectedRows, errorMsg, runningQuery,
    setCurrentQuery, addQueryToHistory, setLastResults, setExecutionStats, setErrorMsg, setRunningQuery
  } = useQueryStore();

  const [historyCollapsed, setHistoryCollapsed] = useState(true);
  const [templateVal, setTemplateVal] = useState('');
  const [lineScrollTop, setLineScrollTop] = useState(0);
  const [activeLine, setActiveLine] = useState(0);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [suggestionPosition, setSuggestionPosition] = useState({ top: 56, left: 64 });
  const [columnCache, setColumnCache] = useState<Record<string, string[]>>({});
  const [resultSets, setResultSets] = useState<ResultSet[]>([]);
  const [activeResultIndex, setActiveResultIndex] = useState(0);
  const [fullScreenResults, setFullScreenResults] = useState(false);
  const [copiedCell, setCopiedCell] = useState<string | null>(null);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [savedQueries, setSavedQueries] = useState<SavedQuery[]>([]);
  const [showSaveInput, setShowSaveInput] = useState(false);
  const [saveName, setSaveName] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const lineNumbers = useMemo(() => currentQuery.split('\n').map((_, index) => index + 1), [currentQuery]);
  const activeResult = resultSets[activeResultIndex];
  const activeSelectResult = activeResult?.result?.type === 'select' ? activeResult.result : null;

  useEffect(() => {
    setHistoryEntries(safeLoad<HistoryEntry[]>(HISTORY_KEY, []));
    setSavedQueries(safeLoad<SavedQuery[]>(SAVED_QUERIES_KEY, []));
  }, []);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!fullScreenResults) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullScreenResults(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullScreenResults]);

  const updateActiveLine = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const cursor = textarea.selectionStart;
    const line = currentQuery.slice(0, cursor).split('\n').length - 1;
    setActiveLine(line);
  }, [currentQuery]);

  const updateSuggestions = useCallback(async () => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const cursor = textarea.selectionStart;
    const dotMatch = getDotContext(currentQuery, cursor);
    const nextSuggestions: Suggestion[] = [];

    if (dotMatch) {
      const tableName = dotMatch[1];
      const typedColumn = dotMatch[2] || '';
      let columns = columnCache[tableName];

      if (!columns && tables.includes(tableName)) {
        try {
          const response = await API.getTableColumns(tableName);
          columns = (Array.isArray(response) ? response : response.columns || [])
            .map((column: any) => column.column_name || column.name || String(column))
            .filter(Boolean);
          setColumnCache((prev) => ({ ...prev, [tableName]: columns }));
        } catch {
          columns = [];
        }
      }

      if (typedColumn.length >= 0) {
        (columns || [])
          .filter((column) => column.toLowerCase().startsWith(typedColumn.toLowerCase()))
          .slice(0, 6)
          .forEach((column) => nextSuggestions.push({ label: column, type: 'column', replacement: column }));
      }
    } else {
      const word = getCurrentWord(currentQuery, cursor);
      if (word.length >= 2) {
        tables
          .filter((table) => table.toLowerCase().startsWith(word.toLowerCase()))
          .slice(0, 6)
          .forEach((table) => nextSuggestions.push({ label: table, type: 'table', replacement: table }));

        if (word === word.toUpperCase()) {
          SQL_KEYWORDS
            .filter((keyword) => keyword.startsWith(word.toUpperCase()))
            .slice(0, 6 - nextSuggestions.length)
            .forEach((keyword) => nextSuggestions.push({ label: keyword, type: 'keyword', replacement: keyword }));
        }
      }
    }

    const line = currentQuery.slice(0, cursor).split('\n').length - 1;
    const col = currentQuery.slice(0, cursor).split('\n').pop()?.length || 0;
    setSuggestionPosition({
      top: EDITOR_PADDING_TOP + (line * LINE_HEIGHT) - lineScrollTop + LINE_HEIGHT,
      left: Math.min(520, 64 + col * 8)
    });
    setSuggestions(nextSuggestions.slice(0, 6));
    setSuggestionIndex(0);
  }, [columnCache, currentQuery, lineScrollTop, tables]);

  useEffect(() => {
    updateActiveLine();
    updateSuggestions();
  }, [currentQuery, updateActiveLine, updateSuggestions]);

  const setEditorValue = (value: string, cursorStart?: number, cursorEnd?: number) => {
    setCurrentQuery(value);
    window.setTimeout(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      if (cursorStart !== undefined) {
        textarea.setSelectionRange(cursorStart, cursorEnd ?? cursorStart);
        updateActiveLine();
      }
    }, 0);
  };

  const recordHistory = (entry: HistoryEntry) => {
    setHistoryEntries((prev) => {
      const filtered = prev.filter((item) => item.sql !== entry.sql);
      const next = [entry, ...filtered].slice(0, 50);
      safeSave(HISTORY_KEY, next);
      return next;
    });
  };

  const formatSQL = () => {
    const sql = currentQuery.trim();
    if (!sql) return;

    const keywords = [
      'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT JOIN', 'RIGHT JOIN',
      'INNER JOIN', 'OUTER JOIN', 'ON', 'GROUP BY', 'ORDER BY',
      'LIMIT', 'INSERT INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE FROM'
    ];
    let formatted = sql;
    keywords.forEach(kw => {
      const regex = new RegExp(`\\b${kw}\\b`, 'gi');
      formatted = formatted.replace(regex, kw);
    });

    const clauses = [
      'FROM', 'WHERE', 'JOIN', 'LEFT JOIN', 'RIGHT JOIN',
      'INNER JOIN', 'OUTER JOIN', 'GROUP BY', 'ORDER BY',
      'LIMIT', 'VALUES', 'SET'
    ];
    clauses.forEach(clause => {
      const regex = new RegExp(`\\s+${clause}\\b`, 'g');
      formatted = formatted.replace(regex, `\n${clause}`);
    });

    setEditorValue(formatted.trim());
  };

  const handleInsertTemplate = (val: string) => {
    const template = SQL_TEMPLATES.find((item) => item.id === val);
    if (!template) return;

    const placeholderMatch = template.sql.match(/\b(column1|table_name|condition|value1|id|table_a)\b/);
    setEditorValue(
      template.sql,
      placeholderMatch?.index,
      placeholderMatch?.index !== undefined ? placeholderMatch.index + placeholderMatch[0].length : undefined
    );
    setTemplateVal('');
  };

  const runQuery = async () => {
    const sql = currentQuery.trim();
    if (!sql) {
      setErrorMsg('Type a SQL statement first.');
      return;
    }

    const statements = splitSqlStatements(sql);
    if (!statements.length) {
      setErrorMsg('Type a SQL statement first.');
      return;
    }

    setErrorMsg(null);
    setRunningQuery(true);
    setLastResults(null);
    setExecutionStats(null, null, null);
    setResultSets([]);
    setActiveResultIndex(0);

    const collected: ResultSet[] = [];

    for (const statement of statements) {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), queryTimeout * 1000);
      const startTime = performance.now();

      try {
        const result = await API.executeQuery(statement, controller.signal);
        window.clearTimeout(timeoutId);
        const durationMs = Math.round(performance.now() - startTime);

        if (result.type === 'error') {
          const message = result.message || 'Query failed';
          collected.push({ sql: statement, result, duration_ms: durationMs, status: 'error', error_message: message });
          recordHistory({
            sql: statement,
            executed_at: new Date().toISOString(),
            duration_ms: durationMs,
            row_count: 0,
            status: 'error',
            error_message: message
          });
        } else {
          const rows = result.rows || [];
          const rowTotal = result.type === 'select' ? (result.row_count ?? rows.length) : (result.affected_rows ?? 0);
          collected.push({ sql: statement, result, duration_ms: durationMs, status: 'success' });
          addQueryToHistory(statement);
          recordHistory({
            sql: statement,
            executed_at: new Date().toISOString(),
            duration_ms: durationMs,
            row_count: rowTotal,
            status: 'success'
          });
        }
      } catch (err: any) {
        window.clearTimeout(timeoutId);
        const durationMs = Math.round(performance.now() - startTime);
        const message = err.name === 'AbortError'
          ? `Query aborted: exceeded timeout of ${queryTimeout} seconds.`
          : err.message || 'Query failed';

        collected.push({ sql: statement, result: null, duration_ms: durationMs, status: 'error', error_message: message });
        recordHistory({
          sql: statement,
          executed_at: new Date().toISOString(),
          duration_ms: durationMs,
          row_count: 0,
          status: 'error',
          error_message: message
        });
      }
    }

    const firstSelect = collected.find((item) => item.result?.type === 'select')?.result;
    const firstModify = collected.find((item) => item.result?.type === 'modify')?.result;
    const firstError = collected.find((item) => item.status === 'error');
    const totalDuration = collected.reduce((sum, item) => sum + item.duration_ms, 0);

    if (firstSelect) {
      const rows = firstSelect.rows || [];
      setLastResults({ columns: firstSelect.columns || [], rows });
      setExecutionStats(totalDuration, firstSelect.row_count ?? rows.length, null);
    } else if (firstModify) {
      setExecutionStats(totalDuration, null, firstModify.affected_rows ?? 0);
    } else {
      setExecutionStats(totalDuration, null, null);
    }

    setErrorMsg(firstError ? `${firstError.error_message} (took ${firstError.duration_ms}ms)` : null);
    setResultSets(collected);
    setRunningQuery(false);
  };

  const applySuggestion = (suggestion: Suggestion) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const cursor = textarea.selectionStart;
    const dotMatch = getDotContext(currentQuery, cursor);
    const word = getCurrentWord(currentQuery, cursor);
    const replaceLength = dotMatch ? (dotMatch[2] || '').length : word.length;
    const start = cursor - replaceLength;
    const next = `${currentQuery.slice(0, start)}${suggestion.replacement}${currentQuery.slice(cursor)}`;
    const nextCursor = start + suggestion.replacement.length;
    setSuggestions([]);
    setEditorValue(next, nextCursor);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSuggestionIndex((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSuggestionIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        applySuggestion(suggestions[suggestionIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSuggestions([]);
        return;
      }
    }

    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      runQuery();
      return;
    }

    const textarea = e.currentTarget;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    if (e.key === 'Tab') {
      e.preventDefault();
      const next = `${currentQuery.slice(0, start)}  ${currentQuery.slice(end)}`;
      setEditorValue(next, start + 2);
      return;
    }

    const pairs: Record<string, string> = { '(': ')', "'": "'", '"': '"' };
    if (!e.ctrlKey && !e.metaKey && !e.altKey && pairs[e.key]) {
      e.preventDefault();
      const selected = currentQuery.slice(start, end);
      const next = `${currentQuery.slice(0, start)}${e.key}${selected}${pairs[e.key]}${currentQuery.slice(end)}`;
      setEditorValue(next, start + 1, start + 1 + selected.length);
    }
  };

  const handleEditorScroll = (event: React.UIEvent<HTMLTextAreaElement>) => {
    const top = event.currentTarget.scrollTop;
    setLineScrollTop(top);
    if (gutterRef.current) gutterRef.current.scrollTop = top;
  };

  const handleExportCSV = () => {
    if (!activeSelectResult) return;
    const columns = activeSelectResult.columns || [];
    const rows = activeSelectResult.rows || [];
    const headers = columns.join(',');
    const csvRows = rows.map(row =>
      columns.map(col => {
        const val = row[col] == null ? '' : String(row[col]);
        const escaped = val.replace(/"/g, '""');
        return `"${escaped}"`;
      }).join(',')
    );
    const csvContent = [headers, ...csvRows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `query_results_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported results to CSV.', 'success');
  };

  const copyCellValue = async (value: any, cellKey: string) => {
    try {
      await navigator.clipboard.writeText(value == null ? 'NULL' : String(value));
      setCopiedCell(cellKey);
      window.setTimeout(() => setCopiedCell(null), 900);
    } catch {
      showToast('Could not copy cell value.', 'error');
    }
  };

  const loadSql = (sql: string) => {
    setEditorValue(sql, sql.length);
    showToast('Loaded query into editor.', 'info');
  };

  const deleteHistoryEntry = (index: number) => {
    setHistoryEntries((prev) => {
      const next = prev.filter((_, itemIndex) => itemIndex !== index);
      safeSave(HISTORY_KEY, next);
      return next;
    });
  };

  const clearEnhancedHistory = () => {
    setHistoryEntries([]);
    safeSave(HISTORY_KEY, []);
  };

  const saveCurrentQuery = () => {
    const name = saveName.trim();
    const sql = currentQuery.trim();
    if (!name || !sql) return;

    const next = [
      {
        id: Date.now().toString(),
        name,
        sql,
        created_at: new Date().toISOString()
      },
      ...savedQueries
    ];
    setSavedQueries(next);
    safeSave(SAVED_QUERIES_KEY, next);
    setSaveName('');
    setShowSaveInput(false);
    showToast('Saved query.', 'success');
  };

  const deleteSavedQuery = (id: string) => {
    const next = savedQueries.filter((query) => query.id !== id);
    setSavedQueries(next);
    safeSave(SAVED_QUERIES_KEY, next);
  };

  const renderResultBody = () => {
    if (runningQuery) {
      return (
        <div className="flex-1 flex flex-col gap-3 p-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="grid grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((__, colIndex) => (
                <Skeleton key={colIndex} height="18px" />
              ))}
            </div>
          ))}
        </div>
      );
    }

    if (activeResult?.status === 'error') {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mb-3" />
          <h3 className="font-semibold text-text-main text-lg mb-1">Query failed</h3>
          <p className="text-xs text-red-500 font-mono max-w-md">{activeResult.error_message}</p>
        </div>
      );
    }

    if (activeSelectResult) {
      const columns = activeSelectResult.columns || [];
      const rows = activeSelectResult.rows || [];
      return (
        <div className="flex-grow flex flex-col min-h-0">
          <div className="flex-1 overflow-auto">
            <table className="w-full border-collapse text-left text-sm text-text-2">
              <thead className="bg-s2 text-xs font-semibold text-text-2 uppercase tracking-wider sticky top-0 z-10 border-b border-border font-mono">
                <tr>
                  {columns.map((column) => (
                    <th key={column} className="px-5 py-3.5 font-mono">
                      <span className="inline-flex items-center gap-2">
                        {column}
                        <span className="px-1.5 py-0.5 rounded-sm bg-white border border-border text-[10px] text-text-2 normal-case">
                          {inferColumnType(rows, column)}
                        </span>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-transparent">
                {rows.map((row, rowIndex) => (
                  <tr key={rowIndex} className="hover:bg-s2 transition-colors">
                    {columns.map((column) => {
                      const cellKey = `${rowIndex}-${column}`;
                      const value = row[column];
                      return (
                        <td
                          key={column}
                          onClick={() => copyCellValue(value, cellKey)}
                          className="relative px-5 py-3.5 text-text-main font-mono break-all max-w-[240px] cursor-pointer"
                          title="Click to copy"
                        >
                          {value === null || value === undefined ? (
                            <span className="px-1.5 py-0.5 bg-s2 border border-border rounded-sm text-[10px] italic text-text-2">NULL</span>
                          ) : (
                            String(value)
                          )}
                          {copiedCell === cellKey && (
                            <span className="absolute right-2 top-1 text-[10px] bg-white border border-border rounded-sm px-1.5 py-0.5 text-text-main shadow-sm">
                              Copied
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="shrink-0 p-3 bg-s2 border-t border-border text-xs text-text-2 font-mono">
            Showing {rows.length} of {activeSelectResult.row_count ?? rows.length} rows · {activeResult.duration_ms}ms · {resultSets.length || 1} statement(s)
          </div>
        </div>
      );
    }

    if (activeResult?.result?.type === 'modify') {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <CheckCircle className="w-12 h-12 text-green-500 mb-3" />
          <h3 className="font-semibold text-text-main text-lg mb-1">
            {activeResult.result.affected_rows ?? 0} row{activeResult.result.affected_rows === 1 ? '' : 's'} affected
          </h3>
          <p className="text-xs text-text-2">Status: Success (took {activeResult.duration_ms}ms)</p>
        </div>
      );
    }

    if (lastResults) {
      return (
        <div className="flex-grow flex flex-col min-h-0">
          <div className="flex-1 overflow-auto">
            <table className="w-full border-collapse text-left text-sm text-text-2">
              <thead className="bg-s2 text-xs font-semibold text-text-2 uppercase tracking-wider sticky top-0 z-10 border-b border-border font-mono">
                <tr>{lastResults.columns.map((c) => <th key={c} className="px-5 py-3.5 font-mono">{c}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-border bg-transparent">
                {lastResults.rows.map((row, index) => (
                  <tr key={index} className="hover:bg-s2 transition-colors">
                    {lastResults.columns.map((c) => (
                      <td key={c} className="px-5 py-3.5 text-text-main font-mono break-all max-w-[200px]">
                        {row[c] === null || row[c] === undefined ? '' : String(row[c])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="shrink-0 p-3 bg-s2 border-t border-border text-xs text-text-2 font-mono">
            {rowCount} row{rowCount === 1 ? '' : 's'} returned (took {executionTime}ms)
          </div>
        </div>
      );
    }

    if (affectedRows !== null) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <CheckCircle className="w-12 h-12 text-green-500 mb-3" />
          <h3 className="font-semibold text-text-main text-lg mb-1">{affectedRows} row{affectedRows === 1 ? '' : 's'} affected</h3>
          <p className="text-xs text-text-2">Status: Success (took {executionTime}ms)</p>
        </div>
      );
    }

    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
        <Terminal className="w-12 h-12 text-text-2 mb-4" />
        <h3 className="font-semibold text-text-main mb-2">Run a query to see results</h3>
        <p className="text-xs text-text-2 max-w-sm">
          SELECT, INSERT, UPDATE, DELETE, CREATE, DROP — all supported.
        </p>
      </div>
    );
  };

  return (
    <div className="p-6 overflow-y-auto h-full flex flex-col gap-5 min-h-0">
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-5 min-h-0 items-stretch">
        <div className="bg-white border border-border rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between shrink-0 border-b border-border pb-4">
            <h2 className="text-lg font-semibold text-text-main">SQL Editor</h2>
            <div className="flex items-center gap-2">
              {showSaveInput ? (
                <div className="flex items-center gap-2">
                  <input
                    value={saveName}
                    onChange={(event) => setSaveName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') saveCurrentQuery();
                      if (event.key === 'Escape') setShowSaveInput(false);
                    }}
                    placeholder="Query name"
                    className="px-3 py-2 border border-border rounded-md text-xs text-text-main bg-white focus:outline-hidden focus:border-rail"
                  />
                  <button
                    onClick={saveCurrentQuery}
                    disabled={!saveName.trim() || !currentQuery.trim()}
                    className="px-3 py-2 bg-rail text-accent text-xs font-bold rounded-md hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setShowSaveInput(false)}
                    className="text-xs text-text-2 hover:text-text-main cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setShowSaveInput(true)}
                  className="w-9 h-9 border border-border rounded-full flex items-center justify-center text-text-2 hover:text-text-main cursor-pointer transition-colors"
                  title="Save Query"
                >
                  <Save className="w-4 h-4" />
                </button>
              )}
              <select
                value={templateVal}
                onChange={(e) => {
                  setTemplateVal(e.target.value);
                  handleInsertTemplate(e.target.value);
                }}
                className="px-3.5 py-2 border border-border hover:border-rail rounded-full text-xs font-semibold text-[--color-text-main] bg-transparent focus:outline-hidden cursor-pointer"
              >
                <option value="" disabled className="bg-surface">Templates</option>
                {SQL_TEMPLATES.map((template) => (
                  <option key={template.id} value={template.id} className="bg-surface">{template.label}</option>
                ))}
              </select>
              <button
                onClick={formatSQL}
                className="w-9 h-9 border border-border rounded-full flex items-center justify-center text-text-2 hover:text-text-main cursor-pointer transition-colors"
                title="Format SQL"
              >
                <AlignLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setEditorValue('', 0)}
                className="w-9 h-9 border border-border rounded-full flex items-center justify-center text-text-2 hover:text-text-main cursor-pointer transition-colors"
                title="Clear Editor"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                onClick={runQuery}
                disabled={runningQuery}
                className="flex items-center gap-1.5 px-4 py-2 bg-rail text-accent text-xs font-bold rounded-md hover:opacity-90 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 cursor-pointer"
              >
                {runningQuery ? <Spinner className="w-3.5 h-3.5 border-t-accent" /> : <Play className="w-3.5 h-3.5 fill-accent text-accent" />}
                {runningQuery ? 'Running...' : 'Run'}
              </button>
            </div>
          </div>

          <div className="relative flex-1 min-h-[240px]">
            <div
              ref={gutterRef}
              className="absolute left-0 top-0 bottom-0 w-12 overflow-hidden border border-border border-r-0 rounded-l-xl bg-zinc-50 pt-4 pb-4 font-mono text-xs text-text-2 text-right pr-2 leading-6 pointer-events-none z-10"
            >
              {lineNumbers.map((number) => (
                <div key={number} style={{ height: LINE_HEIGHT }}>{number}</div>
              ))}
            </div>
            <div
              className="absolute left-12 right-0 h-6 bg-s2 pointer-events-none z-0"
              style={{ top: EDITOR_PADDING_TOP + (activeLine * LINE_HEIGHT) - lineScrollTop }}
            />
            <textarea
              ref={textareaRef}
              value={currentQuery}
              onChange={(e) => setCurrentQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              onKeyUp={updateActiveLine}
              onClick={updateActiveLine}
              onScroll={handleEditorScroll}
              placeholder="SELECT * FROM your_table LIMIT 100;"
              spellCheck={false}
              style={{ lineHeight: `${LINE_HEIGHT}px` }}
              className="relative z-[1] w-full h-full bg-transparent border border-border p-4 pl-16 rounded-xl text-sm font-mono text-text-main placeholder-text-2 resize-none outline-hidden focus:border-rail/30 transition-colors min-h-[240px]"
            />
            {suggestions.length > 0 && (
              <div
                className="absolute z-30 w-56 bg-white border border-border rounded-xl shadow-sm overflow-hidden"
                style={{ top: suggestionPosition.top, left: suggestionPosition.left }}
              >
                {suggestions.map((suggestion, index) => (
                  <button
                    key={`${suggestion.type}-${suggestion.label}`}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      applySuggestion(suggestion);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs font-mono cursor-pointer ${index === suggestionIndex ? 'bg-s2 text-text-main' : 'text-text-2 hover:bg-s2 hover:text-text-main'}`}
                  >
                    <span>{suggestion.label}</span>
                    <span className="text-[10px] font-sans">{suggestion.type}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className={`${fullScreenResults ? 'fixed inset-4 z-[90]' : ''} bg-white border border-border rounded-2xl p-5 flex flex-col gap-4 min-w-0`}>
          <div className="flex items-center justify-between shrink-0 border-b border-border pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <h2 className="text-lg font-semibold text-text-main">Results</h2>
              {resultSets.length > 1 && (
                <div className="flex items-center gap-1 overflow-x-auto">
                  {resultSets.map((result, index) => (
                    <button
                      key={`${result.sql}-${index}`}
                      onClick={() => setActiveResultIndex(index)}
                      className={`px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer ${activeResultIndex === index ? 'border-rail text-text-main bg-s2' : 'border-border text-text-2 hover:text-text-main'}`}
                    >
                      Result {index + 1}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              {activeSelectResult && (
                <button
                  onClick={handleExportCSV}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 border border-border hover:border-text-main rounded-full text-xs font-semibold text-text-main cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              )}
              <button
                onClick={() => setFullScreenResults((prev) => !prev)}
                className="w-8 h-8 border border-border rounded-full flex items-center justify-center text-text-2 hover:text-text-main cursor-pointer transition-colors"
                title={fullScreenResults ? 'Exit full screen' : 'Full screen results'}
              >
                {fullScreenResults ? <X className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl font-mono leading-normal shrink-0">
              {errorMsg}
            </div>
          )}

          <div className="flex-1 overflow-auto bg-transparent border border-border rounded-xl flex flex-col min-h-[250px]">
            {renderResultBody()}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 shrink-0">
        <div className="bg-white border border-border rounded-2xl p-4 flex flex-col gap-2">
          <button
            onClick={() => setHistoryCollapsed(!historyCollapsed)}
            className="flex justify-between items-center w-full font-semibold text-sm text-[--color-text-main] hover:text-text-main cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <History className="w-4.5 h-4.5 text-[--color-text-muted]" />
              Query History
            </span>
            {historyCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>

          {!historyCollapsed && (
            <div className="mt-2 flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-text-2 font-semibold">Last 50 executions</span>
                {historyEntries.length > 0 && (
                  <button
                    onClick={clearEnhancedHistory}
                    className="text-xs font-semibold text-red-500 hover:text-red-600 cursor-pointer"
                  >
                    Clear All History
                  </button>
                )}
              </div>
              {historyEntries.length === 0 ? (
                <div className="text-xs text-[--color-text-muted] italic py-1">No query history yet</div>
              ) : (
                historyEntries.map((entry, idx) => (
                  <div
                    key={`${entry.executed_at}-${idx}`}
                    onClick={() => loadSql(entry.sql)}
                    className={`bg-s2 hover:bg-zinc-100 border border-border border-l-4 p-2.5 rounded-xl cursor-pointer transition-all flex justify-between items-start gap-4 ${entry.status === 'success' ? 'border-l-green-500' : 'border-l-red-500'}`}
                    title="Click to load into editor"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs text-text-main truncate">{truncateSql(entry.sql)}</div>
                      <div className="text-[10px] text-text-2 mt-1">
                        {formatRelativeTime(entry.executed_at)} · {entry.duration_ms}ms · {entry.status === 'success' ? `${entry.row_count} row${entry.row_count === 1 ? '' : 's'}` : entry.error_message}
                      </div>
                    </div>
                    <button
                      onClick={(event) => {
                        event.stopPropagation();
                        deleteHistoryEntry(idx);
                      }}
                      className="text-text-2 hover:text-red-500 cursor-pointer shrink-0"
                      title="Delete history entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="bg-white border border-border rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex justify-between items-center w-full font-semibold text-sm text-[--color-text-main]">
            <span className="flex items-center gap-2">
              <Save className="w-4.5 h-4.5 text-[--color-text-muted]" />
              Saved Queries
            </span>
            <span className="text-xs text-text-2">{savedQueries.length}</span>
          </div>
          <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
            {savedQueries.length === 0 ? (
              <div className="text-xs text-[--color-text-muted] italic py-1">No saved queries yet</div>
            ) : (
              savedQueries.map((query) => (
                <div key={query.id} className="bg-s2 border border-border p-2.5 rounded-xl flex justify-between items-start gap-4">
                  <div className="min-w-0">
                    <div className="font-semibold text-xs text-text-main truncate">{query.name}</div>
                    <div className="font-mono text-xs text-text-2 truncate mt-1">{truncateSql(query.sql)}</div>
                    <div className="text-[10px] text-text-2 mt-1">{new Date(query.created_at).toLocaleDateString()}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => loadSql(query.sql)}
                      className="text-xs font-semibold text-text-main hover:text-rail cursor-pointer"
                    >
                      Load
                    </button>
                    <button
                      onClick={() => deleteSavedQuery(query.id)}
                      className="text-text-2 hover:text-red-500 cursor-pointer"
                      title="Delete saved query"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
