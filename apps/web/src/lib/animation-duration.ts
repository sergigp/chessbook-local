import type { AnimationSpeed } from '@chessbook/domain/settings/animation-speed';

/** Board animation duration (ms) per `animation` setting. */
export const ANIMATION_MS: Record<AnimationSpeed, number> = { none: 0, fast: 120, normal: 220, slow: 380 };
