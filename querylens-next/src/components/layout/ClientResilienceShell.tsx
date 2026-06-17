'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { API } from '@/lib/api';
import { useConnectionStore } from '@/lib/store';
import { useToast } from '@/components/ui/Toast';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';

export function ClientResilienceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { connected, resetConnection, setConnection } = useConnectionStore();
  const { showToast } = useToast();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(true);
    setProgress(80);
    const complete = window.setTimeout(() => setProgress(100), 120);
    const hide = window.setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 320);
    return () => {
      window.clearTimeout(complete);
      window.clearTimeout(hide);
    };
  }, [pathname]);

  useEffect(() => {
    const handleDisconnect = () => {
      resetConnection();
      showToast('Connection lost — please reconnect', 'error');
    };
    const handleSlowRequest = () => {
      showToast('This is taking longer than expected...', 'info');
    };
    window.addEventListener('querylens:disconnected', handleDisconnect);
    window.addEventListener('querylens:slow-request', handleSlowRequest);
    return () => {
      window.removeEventListener('querylens:disconnected', handleDisconnect);
      window.removeEventListener('querylens:slow-request', handleSlowRequest);
    };
  }, [resetConnection, showToast]);

  useEffect(() => {
    const checkStatus = async () => {
      try {
        const status = await API.getStatus();
        const storeConnected = useConnectionStore.getState().connected;
        if (!status.connected && storeConnected) {
          resetConnection();
          window.dispatchEvent(new CustomEvent('querylens:disconnected'));
        } else if (status.connected && !storeConnected) {
          setConnection(true, {
            database: status.database,
            host: status.host,
            port: status.port,
            user: status.user,
            type: status.type,
          });
        }
      } catch {
        if (useConnectionStore.getState().connected) {
          resetConnection();
          window.dispatchEvent(new CustomEvent('querylens:disconnected'));
        }
      }
    };

    const timer = window.setInterval(checkStatus, 30000);
    if (connected) checkStatus();
    return () => window.clearInterval(timer);
  }, [connected, resetConnection, setConnection]);

  return (
    <>
      {visible && (
        <div className="fixed left-0 right-0 top-0 z-[9999] h-0.5 bg-transparent">
          <div
            className="h-full bg-accent transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
      <ErrorBoundary>{children}</ErrorBoundary>
    </>
  );
}
