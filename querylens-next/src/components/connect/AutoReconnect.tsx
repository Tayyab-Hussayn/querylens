'use client';

import { useEffect } from 'react';
import { API } from '@/lib/api';
import { useConnectionStore, useExplorerStore } from '@/lib/store';
import { useToast } from '@/components/ui/Toast';

export function AutoReconnect() {
  const { setConnection } = useConnectionStore();
  const { setTables } = useExplorerStore();
  const { showToast } = useToast();

  useEffect(() => {
    API.request('/api/connections/auto-reconnect', { method: 'POST' })
      .then(async (res: any) => {
        if (res.connected) {
          const status = await API.getStatus();
          if (status.connected) {
            setConnection(true, {
              database: status.database,
              host: status.host,
              port: status.port,
              user: status.user,
              type: status.type,
            });
            try {
              const tablesRes = await API.getTables();
              setTables(tablesRes.tables || []);
            } catch (err) {}
            showToast(`Reconnected to ${status.database}`, 'success');
          }
        }
      })
      .catch((err) => {
        console.log('Auto-reconnect skipped/failed:', err.message);
      });
  }, [setConnection, setTables, showToast]);

  return null;
}
