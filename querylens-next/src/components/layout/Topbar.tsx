'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Plus, Bell, ChevronDown, RefreshCw, LogOut, Settings, Star, Layers, Activity } from 'lucide-react';
import { useConnectionStore } from '@/lib/store';
import { useConnectModal } from '@/components/modals/ConnectModal';
import { API } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { useRef, useState, useEffect } from 'react';

export function Topbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { connected, database, resetConnection, setConnection } = useConnectionStore();
  const { openModal } = useConnectModal();
  const { showToast } = useToast();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Restore connection state on mount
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
        console.error('Failed to restore connection status:', err);
        resetConnection();
      });
  }, [setConnection, resetConnection]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const handleDisconnect = async () => {
    setDropdownOpen(false);
    if (!confirm('Disconnect from the database?')) return;
    try {
      await API.disconnect();
      resetConnection();
      showToast('Disconnected.', 'success');
    } catch (err: any) {
      showToast(`Disconnect failed: ${err.message}`, 'error');
    }
  };

  const handleSwitchDB = () => {
    setDropdownOpen(false);
    openModal();
  };

  const renderTitle = () => {
    switch (pathname) {
      case '/dashboard':
        return (
          <h1 className="text-2xl font-display font-extrabold tracking-tight text-rail flex items-center gap-1.5 flex-wrap">
            <span>Managing</span>
            <span className="bg-accent text-rail rounded-full px-2.5 py-0.5 text-xs font-semibold flex items-center gap-1">
              <Activity className="w-3.5 h-3.5" />
              Your Data
            </span>
            <span>and</span>
            <span className="border border-border text-text-2 rounded-full px-2.5 py-0.5 text-xs font-semibold flex items-center gap-1 bg-white">
              <Star className="w-3.5 h-3.5 text-accent fill-accent" />
              Workflows
            </span>
          </h1>
        );
      case '/explorer':
        return (
          <h1 className="text-2xl font-display font-extrabold tracking-tight text-rail flex items-center gap-1.5 flex-wrap">
            <span>Explore</span>
            <span className="bg-accent text-rail rounded-full px-2.5 py-0.5 text-xs font-semibold flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" />
              Database
            </span>
            <span className="border border-border text-text-2 rounded-full px-2.5 py-0.5 text-xs font-semibold flex items-center gap-1 bg-white">
              <Star className="w-3.5 h-3.5 text-accent fill-accent" />
              Tables
            </span>
          </h1>
        );
      case '/query':
        return (
          <h1 className="text-2xl font-display font-extrabold tracking-tight text-rail flex items-center gap-1.5 flex-wrap">
            <span>SQL</span>
            <span className="bg-accent text-rail rounded-full px-2.5 py-0.5 text-xs font-semibold flex items-center gap-1">
              <Activity className="w-3.5 h-3.5" />
              Query
            </span>
            <span className="border border-border text-text-2 rounded-full px-2.5 py-0.5 text-xs font-semibold flex items-center gap-1 bg-white">
              <Star className="w-3.5 h-3.5 text-accent fill-accent" />
              Editor
            </span>
          </h1>
        );
      case '/settings':
        return (
          <h1 className="text-2xl font-display font-extrabold tracking-tight text-rail flex items-center gap-1.5 flex-wrap">
            <span>System</span>
            <span className="bg-accent text-rail rounded-full px-2.5 py-0.5 text-xs font-semibold flex items-center gap-1">
              <Settings className="w-3.5 h-3.5" />
              Configuration
            </span>
          </h1>
        );
      default:
        return (
          <h1 className="text-2xl font-display font-extrabold tracking-tight text-rail">
            QueryLens
          </h1>
        );
    }
  };

  return (
    <header className="flex items-center justify-between shrink-0 bg-transparent py-2">
      {/* Title */}
      {renderTitle()}

      {/* Right actions */}
      <div className="flex items-center gap-3">
        {/* Settings Cog */}
        <button
          onClick={() => router.push('/settings')}
          className="w-10 h-10 rounded-full border border-border bg-white flex items-center justify-center text-zinc-500 hover:text-rail transition-colors cursor-pointer"
          title="Settings"
        >
          <Settings className="w-4.5 h-4.5" />
        </button>

        {/* Notifications Bell */}
        <button className="w-10 h-10 rounded-full border border-border bg-white flex items-center justify-center text-zinc-500 hover:text-rail transition-colors cursor-pointer">
          <Bell className="w-4.5 h-4.5" />
        </button>

        {/* Connect / Connected Button */}
        <div className="relative" ref={dropdownRef}>
          {connected ? (
            <>
              <button
                onClick={() => setDropdownOpen((v) => !v)}
                className="flex items-center gap-2.5 px-4 py-2 rounded-full border border-border bg-white text-text-main font-semibold hover:bg-zinc-50 transition-all cursor-pointer shadow-xs"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse shadow-[0_0_8px_2px_rgba(34,197,94,0.5)]" />
                <span className="font-mono text-xs text-text-2">{database}</span>
                <ChevronDown className="w-3.5 h-3.5 text-text-2 transition-transform duration-200" />
              </button>

              {/* Dropdown */}
              {dropdownOpen && (
                <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-48 bg-rail border border-border rounded-xl overflow-hidden shadow-2xl">
                  <button
                    onClick={handleSwitchDB}
                    className="w-full px-4 py-3 flex items-center gap-2.5 text-sm text-white hover:bg-white/5 transition-colors text-left cursor-pointer border-none bg-transparent font-medium"
                  >
                    <RefreshCw className="w-4 h-4 text-accent" />
                    Switch Database
                  </button>
                  <button
                    onClick={handleDisconnect}
                    className="w-full px-4 py-3 flex items-center gap-2.5 text-sm text-red-400 hover:bg-red-500/10 transition-colors text-left cursor-pointer border-none bg-transparent font-medium"
                  >
                    <LogOut className="w-4 h-4" />
                    Disconnect
                  </button>
                </div>
              )}
            </>
          ) : (
            <button
              onClick={openModal}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-rail text-accent font-bold hover:opacity-90 active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-4.5 h-4.5" />
              Connect Database
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
