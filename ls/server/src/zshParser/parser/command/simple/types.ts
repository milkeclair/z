import type { SimpleCommandSyntax } from '../../../ast';
import type { ParseState } from '../../state';

export type SimpleCommandAccumulator = {
  readonly syntax: SimpleCommandSyntax;
  readonly state: ParseState;
  readonly syntaxEndIndex: number;
};
