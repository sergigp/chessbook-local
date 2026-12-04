import { trimConfirmCopy, type BranchTrim } from '../../lib/branch-trim';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';

export type TrimFollowUp = 'stay' | 'rebuild';

export interface TrimBranchDialogProps {
  /** open while defined */
  readonly trim: BranchTrim | undefined;
  /** the removal is running: buttons disabled */
  readonly pending: boolean;
  readonly onCancel: () => void;
  readonly onTrim: (followUp: TrimFollowUp) => void;
}

/** Confirmation with "Cancel", "Trim and rebuild" and "Trim" (danger); copy from `trimConfirmCopy`. */
export function TrimBranchDialog({ trim, pending, onCancel, onTrim }: TrimBranchDialogProps) {
  if (!trim) return null;
  const copy = trimConfirmCopy(trim);
  return (
    <Dialog
      open
      onClose={onCancel}
      title={copy.title}
      description={copy.description}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={() => onTrim('rebuild')} disabled={pending}>
            Trim and rebuild
          </Button>
          <Button variant="danger" onClick={() => onTrim('stay')} loading={pending}>
            Trim
          </Button>
        </>
      }
    />
  );
}
