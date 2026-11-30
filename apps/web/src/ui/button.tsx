import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** default 'secondary' */
  readonly variant?: ButtonVariant;
  /** default 'md' */
  readonly size?: ButtonSize;
  /** icon before the label */
  readonly icon?: ReactNode;
  /** stretch to the container width */
  readonly block?: boolean;
  /** shows a subtle progress state and disables the button */
  readonly loading?: boolean;
}

/**
 * @example <Button variant="primary" size="lg" onClick={start}>Practice 12 moves</Button>
 */
export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  block,
  loading,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={[styles.button, styles[variant], styles[size], block ? styles.block : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {icon && <span className={styles.icon}>{icon}</span>}
      {children}
    </button>
  );
}
