import { EmptyState } from '../ui/empty-state';

export interface ReviewLoadErrorProps {
  readonly message: string;
}

/** A review tab whose games could not be loaded. */
export function ReviewLoadError({ message }: ReviewLoadErrorProps) {
  return <EmptyState title="Could not load your games" description={message} />;
}
