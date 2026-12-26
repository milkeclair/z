import type { Cursor } from '../../cursor';
import type { LexicalContext } from './scope';

/** 次に読む位置と、その位置に適用する字句スコープ。 */
export type LexicalPosition = {
  readonly cursor: Cursor;
  readonly context: LexicalContext;
};
