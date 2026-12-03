import { Skeleton } from '../ui/skeleton';
import styles from './games.module.css';

/** Placeholder rows while a review tab loads. */
export function ReviewListSkeleton() {
  return (
    <div className={styles.skeleton}>
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton key={index} height={52} shape="block" />
      ))}
    </div>
  );
}
