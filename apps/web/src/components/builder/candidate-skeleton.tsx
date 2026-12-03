import { Skeleton } from '../ui/skeleton';
import styles from './builder.module.css';

/** Placeholder rows while the first report loads. */
export function CandidateSkeleton() {
  return (
    <div className={styles.skeletonRows} aria-hidden>
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className={styles.skeletonRow}>
          <Skeleton width={36} height={16} />
          <Skeleton width={`${60 - index * 6}%`} height={12} />
        </div>
      ))}
    </div>
  );
}
