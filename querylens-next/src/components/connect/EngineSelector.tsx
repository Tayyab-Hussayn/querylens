'use client';

import { useEffect, useState } from 'react';
import { Database, Server, Cpu, ArrowRight } from 'lucide-react';
import { API } from '@/lib/api';
import { Spinner } from '@/components/ui/Spinner';

interface Engine {
  engine: string;
  available: boolean;
  version: string | null;
  socket_path: string | null;
}

interface EngineSelectorProps {
  onSelectEngine: (engine: string) => void;
  onManualSetup: () => void;
}

const ENGINE_LABELS: Record<string, { title: string; desc: string }> = {
  postgresql: { title: 'PostgreSQL', desc: 'Powerful open-source object-relational database.' },
  mysql: { title: 'MySQL / MariaDB', desc: 'Popular open-source relational database system.' },
  mongodb: { title: 'MongoDB', desc: 'Document-based NoSQL database server.' },
  sqlite: { title: 'SQLite', desc: 'Embedded, file-based relational database.' },
};

export function EngineSelector({ onSelectEngine, onManualSetup }: EngineSelectorProps) {
  const [engines, setEngines] = useState<Engine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const scanEngines = () => {
    setLoading(true);
    setError(null);
    API.getEngines()
      .then((data) => {
        setEngines(data || []);
      })
      .catch((err) => {
        setError(err.message || 'Failed to scan engines');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    scanEngines();
  }, []);

  return (
    <div className="flex flex-col gap-5">
      <div className="text-center">
        <h3 className="text-base font-semibold text-text-main">Select Database Engine</h3>
        <p className="text-xs text-text-2 mt-1">We scanned your local system for active database services.</p>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-12 gap-3 bg-s2 border border-border rounded-xl">
          <Spinner className="border-t-rail" />
          <span className="text-xs text-text-2">Scanning services...</span>
        </div>
      ) : error ? (
        <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl flex flex-col gap-3 items-center text-center">
          <p>{error}</p>
          <button
            onClick={scanEngines}
            className="px-4 py-1.5 bg-rail text-accent rounded-full text-xs font-semibold hover:opacity-90 transition-all cursor-pointer"
          >
            Retry Scan
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {engines.map((eng) => {
            const meta = ENGINE_LABELS[eng.engine] || { title: eng.engine, desc: '' };
            return (
              <button
                key={eng.engine}
                disabled={!eng.available}
                onClick={() => onSelectEngine(eng.engine)}
                className={`relative p-4 rounded-xl border text-left flex flex-col justify-between transition-all group h-32
                  ${eng.available
                    ? 'bg-white border-border hover:border-accent/50 cursor-pointer shadow-xs hover:scale-[1.01]'
                    : 'bg-zinc-100/50 border-zinc-200/50 opacity-60 cursor-not-allowed'
                  }`}
              >
                <div className="w-full">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center
                        ${eng.available ? 'bg-accent/15 text-rail font-bold' : 'bg-zinc-200 text-zinc-400'}`}>
                        <Database className="w-4.5 h-4.5" />
                      </div>
                      <span className="font-semibold text-sm text-text-main">{meta.title}</span>
                    </div>
                    {eng.available ? (
                      <span className="text-[9px] bg-green-500/10 text-green-600 font-semibold px-2 py-0.5 rounded-full border border-green-500/20">
                        Available
                      </span>
                    ) : (
                      <span className="text-[9px] bg-zinc-200 text-zinc-500 font-semibold px-2 py-0.5 rounded-full">
                        Not detected
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-text-2 mt-2 leading-relaxed line-clamp-2">{meta.desc}</p>
                </div>

                {eng.available && (
                  <div className="w-full flex items-center justify-between mt-1 pt-1.5 border-t border-border/40">
                    <span className="text-[10px] text-text-2 font-mono truncate max-w-[80%]">
                      {eng.version || 'Version unknown'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-text-2 group-hover:text-rail group-hover:translate-x-0.5 transition-all" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="text-center pt-2 border-t border-border">
        <button
          onClick={onManualSetup}
          className="text-xs font-semibold text-text-2 hover:text-rail underline cursor-pointer transition-colors"
        >
          Configure connection parameters manually
        </button>
      </div>
    </div>
  );
}
