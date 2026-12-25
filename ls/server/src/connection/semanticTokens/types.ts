import type { TokenType } from '../../protocol/semanticTokenTypes';
import type { SourceRange } from '../../zshParser/source/location';

export type Span = {
  readonly start: number;
  readonly end: number;
  readonly type: TokenType;
  readonly priority: number;
};

export const MAX_HIGHLIGHT_SPANS = 32768;

export type Classified = {
  readonly range: SourceRange;
  readonly type: TokenType;
  readonly priority: number;
};
