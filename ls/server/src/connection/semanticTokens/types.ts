import type { TokenType } from '../../protocol/semanticTokenTypes';

export type Span = {
  readonly start: number;
  readonly end: number;
  readonly type: TokenType;
  readonly priority: number;
};

export const MAX_HIGHLIGHT_SPANS = 32768;
