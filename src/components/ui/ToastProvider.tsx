import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      window.setTimeout(() => {
        removeToast(id);
      }, 3600);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}

      <div className="pointer-events-none fixed bottom-4 right-4 left-4 sm:left-auto z-50 flex flex-col items-end gap-2.5 sm:w-96">
        <AnimatePresence mode="popLayout">
          {toasts.map((toast) => {
            const styles =
              toast.type === 'success'
                ? 'border-emerald-500/40 bg-[#112420]/95 text-emerald-100'
                : toast.type === 'error'
                  ? 'border-rose-500/40 bg-[#26121A]/95 text-rose-100'
                  : 'border-violet-500/40 bg-[#171B2E]/95 text-slate-100';

            const Icon =
              toast.type === 'success'
                ? CheckCircle2
                : toast.type === 'error'
                  ? AlertCircle
                  : Info;

            const iconColor =
              toast.type === 'success'
                ? 'text-emerald-400'
                : toast.type === 'error'
                  ? 'text-rose-400'
                  : 'text-violet-400';

            return (
              <motion.div
                key={toast.id}
                layout
                initial={{ opacity: 0, y: 20, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.94 }}
                transition={{ duration: 0.18 }}
                className={`pointer-events-auto flex w-full items-center gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-md ${styles}`}
              >
                <Icon className={`h-5 w-5 shrink-0 ${iconColor}`} />
                <p className="flex-1 text-sm font-medium leading-snug">{toast.message}</p>
                <button
                  type="button"
                  onClick={() => removeToast(toast.id)}
                  className="rounded-lg p-1 text-white/50 transition hover:bg-white/10 hover:text-white cursor-pointer"
                  aria-label="Закрыть уведомление"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast должен вызываться внутри <ToastProvider>');
  }
  return ctx;
}