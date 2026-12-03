import { createContext, useContext, type ReactNode } from 'react';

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

export const ToastContext = createContext<Toaster>({ show: () => undefined });

/**
 * Shows short notices at the bottom centre. `ToastProvider` (components/ui/toast) is mounted once in `App`.
 *
 * @example const toast = useToast(); toast.show('Move saved', { tone: 'success', action: { label: 'Undo', onClick: undo } });
 */
export function useToast(): Toaster {
  return useContext(ToastContext);
}
