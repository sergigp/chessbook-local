import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icon';
import styles from './dialog.module.css';

export interface DialogProps {
  readonly open: boolean;
  /** Esc, backdrop click and the close button call this */
  readonly onClose: () => void;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  /** bottom-right buttons */
  readonly footer?: ReactNode;
  /** 'dialog' (centered, default) or 'sheet' (slides in from the right) */
  readonly variant?: 'dialog' | 'sheet';
  readonly children?: ReactNode;
}

/**
 * Modal dialog or right-hand sheet, portalled to `document.body`. Focus moves inside on open and returns on close.
 *
 * @example
 * <Dialog open={open} onClose={() => setOpen(false)} title="Delete repertoire?"
 *   footer={<><Button onClick={close}>Cancel</Button><Button variant="danger" onClick={remove}>Delete</Button></>}>
 *   This removes every move and its practice history.
 * </Dialog>
 */
export function Dialog({ open, onClose, title, description, footer, variant = 'dialog', children }: DialogProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const latestOnClose = useRef(onClose);
  useEffect(() => {
    latestOnClose.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      latestOnClose.current();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className={`${styles.backdrop} ${styles[variant]}`} onMouseDown={() => onClose()} role="presentation">
      <div
        ref={panel}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className={styles.header}>
          <div>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {description && <p className={styles.description}>{description}</p>}
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <Icon name="cross" size={16} />
          </button>
        </header>
        {children && <div className={styles.body}>{children}</div>}
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}
