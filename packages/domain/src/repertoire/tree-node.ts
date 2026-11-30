import { z } from 'zod';
import { Epd } from '../chess/epd';
import { San } from '../chess/san';
import { Uci } from '../chess/uci';

export interface TreeNode {
  uci: Uci;
  san: San;
  epdAfter: Epd;
  mine: boolean;
  disabled: boolean;
  incidence?: number | undefined;
  /** 0..1 retrievability for own moves */
  mastery?: number | undefined;
  due: boolean;
  /** position after this move is a gap */
  gap: boolean;
  children: TreeNode[];
}

export const TreeNode: z.ZodType<TreeNode> = z.lazy(() =>
  z.object({
    uci: Uci,
    san: San,
    epdAfter: Epd,
    mine: z.boolean(),
    disabled: z.boolean(),
    incidence: z.number().optional(),
    mastery: z.number().optional(),
    due: z.boolean(),
    gap: z.boolean(),
    children: z.array(TreeNode),
  }),
);
