'use client';

import { useState, useCallback, createContext, useContext, useRef } from 'react';
import { X } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info';

interface Toast {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextType>({ showToast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

const toastClasses: Record<ToastType, string> = {
  success: 'bg-rail text-accent border border-border border-l-4 border-l-accent',
  error: 'bg-danger text-white border border-border border-l-4 border-l-white',
  info: 'bg-surface text-text-main border border-border border-l-4 border-l-blue-500',
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counterRef = useRef(0);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = counterRef.current++;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const remove = (id: number) => setToasts((prev) => prev.filter((t) => t.id !== id));

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {/* Toast Host */}
      <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-2 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto min-w-[260px] max-w-[420px] flex items-start justify-between gap-3 px-4 py-3 rounded-xl shadow-2xl text-sm animate-[fadeSlide_0.2s_ease-out] ${toastClasses[toast.type]}`}
            style={{ animation: 'fadeSlide 0.2s ease-out' }}
          >
            <span>{toast.message}</span>
            <button
              onClick={() => remove(toast.id)}
              className="opacity-70 hover:opacity-100 shrink-0 cursor-pointer transition-opacity"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
      <style>{`
        @keyframes fadeSlide {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </ToastContext.Provider>
  );
}
