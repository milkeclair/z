import type { DelimiterKind } from './progress';

export type RegionReader = (region: {
  readonly text: string;
  readonly start: number;
  readonly kind: DelimiterKind;
}) => number | null;
