import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icon';
import styles from './toast.module.css';

export type ToastTone = 'neutral' | 'success' | 'danger';

export interface ToastOptions {
  /** default 'neutral' */
  readonly tone?: ToastTone;
  /** ms, default 3500 */
  readonly duration?: number;
  /** e.g. { label: 'Undo', onClick: undo } */
  readonly action?: { readonly label: string; readonly onClick: () => void };
}

export interface Toaster {
  show(message: ReactNode, options?: ToastOptions): void;
}

interface ToastItem extends ToastOptions {
  readonly id: number;
  readonly message: ReactNode;
}

const ToastContext = createContext<Toaster>({ show: () => undefined });

/**
 * Shows short notices at the bottom centre. `ToastProvider` is mounted once in `App`.
 *
 * @example const toast = useToast(); toast.show('Move saved', { tone: 'success', action: { label: 'Undo', onClick: undo } });
 */
export function useToast(): Toaster {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [items, setItems] = useState<readonly ToastItem[]>([]);
  const nextId = useRef(1);
  const dismiss = useCallback((id: number) => setItems((current) => current.filter((item) => item.id !== id)), []);
  const show = useCallback(
    (message: ReactNode, options: ToastOptions = {}) => {
      const id = nextId.current++;
      setItems((current) => [...current.slice(-2), { id, message, ...options }]);
      setTimeout(() => dismiss(id), options.duration ?? 3500);
    },
    [dismiss],
  );
  const toaster = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={toaster}>
      {children}
      <div className={styles.region} role="status" aria-live="polite">
        {items.map((item) => (
          <div key={item.id} className={`${styles.toast} ${styles[item.tone ?? 'neutral']}`}>
            {item.tone === 'success' && <Icon name="check" size={16} />}
            {item.tone === 'danger' && <Icon name="info" size={16} />}
            <span className={styles.message}>{item.message}</span>
            {item.action && (
              <button
                type="button"
                className={styles.action}
                onClick={() => {
                  item.action?.onClick();
                  dismiss(item.id);
                }}
              >
                {item.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
