import { again, done, loop } from '../../../util/loop';
import type { Token } from '../../lexer';
import { advanceState, currentToken } from './cursor';
import type { ParseState } from './types';

const InlineTriviaKinds: ReadonlySet<Token['kind']> = new Set(['whitespace', 'continuation']);
const CommentTriviaKinds: ReadonlySet<Token['kind']> = new Set([
  ...InlineTriviaKinds,
  'comment',
  'hereDocBody',
  'hereDocEnd',
]);
const ContinuingTriviaKinds: ReadonlySet<Token['kind']> = new Set([
  ...CommentTriviaKinds,
  'newline',
]);

function skipKinds(state: ParseState, kinds: ReadonlySet<Token['kind']>): ParseState {
  return loop(state, (cursor) =>
    kinds.has(currentToken(cursor).kind) ? again(advanceState(cursor)) : done(cursor),
  );
}

export function skipTrivia(state: ParseState): ParseState {
  return skipKinds(state, CommentTriviaKinds);
}

export function skipInlineTrivia(state: ParseState): ParseState {
  return skipKinds(state, InlineTriviaKinds);
}

export function skipLineContinuingTrivia(state: ParseState): ParseState {
  return skipKinds(state, ContinuingTriviaKinds);
}
