import type { CSSProperties } from 'react';
import styles from './skeleton.module.css';

export interface SkeletonProps {
  /** CSS width, default '100%' */
  readonly width?: CSSProperties['width'];
  /** CSS height, default 14 */
  readonly height?: CSSProperties['height'];
  /** 'line' (default) | 'block' (larger radius) | 'circle' */
  readonly shape?: 'line' | 'block' | 'circle';
}

/**
 * Shimmering placeholder while data streams in. Never put one over the board.
 *
 * @example <Skeleton width="60%" />  <Skeleton height={52} shape="block" />
 */
export function Skeleton({ width = '100%', height = 14, shape = 'line' }: SkeletonProps) {
  return <span className={`${styles.skeleton} ${styles[shape]}`} style={{ width, height }} aria-hidden />;
}
