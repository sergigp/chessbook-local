import type { Uci } from '@chessbook/domain/chess/uci';
import { Dialog } from '../../ui/dialog';

export interface ModelGamesPanelProps {
  readonly line: Uci[];
  readonly onClose: () => void;
}

/** STUB (B1): B2 replaces this with the model games drawer. Keep the export name and props. */
export function ModelGamesPanel({ onClose }: ModelGamesPanelProps) {
  return (
    <Dialog open variant="sheet" onClose={onClose} title="Model games">
      Master games through this position will be listed here.
    </Dialog>
  );
}
