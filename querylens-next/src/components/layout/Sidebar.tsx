'use client';

import { usePathname, useRouter } from 'next/navigation';
import { LayoutDashboard, Search, Terminal, Settings, Database } from 'lucide-react';
import { useConnectionStore } from '@/lib/store';

const navItems = [
  { icon: LayoutDashboard, path: '/dashboard', label: 'Dashboard' },
  { icon: Search, path: '/explorer', label: 'Explorer' },
  { icon: Terminal, path: '/query', label: 'SQL Editor' },
  { icon: Settings, path: '/settings', label: 'Settings' },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { connected } = useConnectionStore();

  return (
    <aside className="w-16 bg-rail rounded-[28px] flex flex-col justify-between items-center py-6 shrink-0 h-full shadow-lg">
      {/* Top: Logo + Nav */}
      <div className="flex flex-col items-center gap-0">
        {/* Logo */}
        <div className="w-10 h-10 bg-accent rounded-xl flex items-center justify-center mb-10">
          <Database className="w-5 h-5 text-rail" />
        </div>

        {/* Nav Links */}
        <nav className="flex flex-col gap-5">
          {navItems.map(({ icon: Icon, path, label }) => {
            const isActive = pathname === path || (path === '/dashboard' && pathname === '/');
            return (
              <button
                key={path}
                onClick={() => router.push(path)}
                title={label}
                className={`w-11 h-11 flex items-center justify-center rounded-xl transition-all duration-200 cursor-pointer
                  ${isActive
                    ? 'bg-accent text-rail font-semibold'
                    : 'text-zinc-500 hover:text-white hover:bg-white/5'
                  }`}
              >
                <Icon className="w-5 h-5" />
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom: Connection indicator + Avatar */}
      <div className="flex flex-col items-center gap-4">
        {/* User Avatar with adjacent status indicator */}
        <div className="relative">
          <div className="w-9 h-9 rounded-full border-2 border-white/10 overflow-hidden bg-zinc-800">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://api.dicebear.com/7.x/avataaars/svg?seed=QueryLens"
              alt="User"
              className="w-full h-full object-cover"
            />
          </div>
          <span
            title={connected ? 'Connected' : 'Disconnected'}
            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-rail transition-colors duration-300 ${
              connected ? 'bg-green-500 shadow-[0_0_8px_2px_rgba(34,197,94,0.5)]' : 'bg-red-500'
            }`}
          />
        </div>
      </div>
    </aside>
  );
}
