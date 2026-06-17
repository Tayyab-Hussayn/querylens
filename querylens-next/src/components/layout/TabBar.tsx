'use client';

import { useExplorerStore } from '@/lib/store';

const tabs = ['Overview', 'Tables', 'Schema', 'Relationships', 'Indexes', 'Stats', 'Backups'];

export function TabBar() {
  const { activeTab, setActiveTab } = useExplorerStore();

  return (
    <div className="shrink-0 flex gap-2 overflow-x-auto py-1">
      {tabs.map((tab, index) => {
        const isActive = activeTab === index;
        return (
          <button
            key={tab}
            onClick={() => setActiveTab(index)}
            className={`px-4 py-2 text-xs font-semibold rounded-full transition-all duration-200 cursor-pointer border
              ${isActive
                ? 'bg-rail border-rail text-white shadow-xs'
                : 'bg-white border-border text-text-2 hover:bg-zinc-50'
              }`}
          >
            {tab}
          </button>
        );
      })}
    </div>
  );
}
