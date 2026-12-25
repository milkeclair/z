import { again, done, loop } from '../../../util/loop';
import type { Token } from '../../lexer';
import type { ParseState } from './types';

type TriviaMode = 'inline' | 'withoutNewline' | 'continuing';

const inline: ReadonlySet<Token['kind']> = new Set(['whitespace', 'continuation']);
const withoutNewline: ReadonlySet<Token['kind']> = new Set([
  ...inline,
  'comment',
  'hereDocBody',
  'hereDocEnd',
]);
const continuing: ReadonlySet<Token['kind']> = new Set([...withoutNewline, 'newline']);
const kinds: Readonly<Record<TriviaMode, ReadonlySet<Token['kind']>>> = {
  inline,
  withoutNewline,
  continuing,
};

/** 文法上許される空白・コメント・改行の範囲で字句位置だけ進める。 */
export function skipTrivia(state: ParseState, mode: TriviaMode = 'withoutNewline'): ParseState {
  const { tokens, eof } = state.source;
  const skipped = kinds[mode];

  if (!skipped.has((tokens[state.index] ?? eof).kind)) {
    return state;
  }

  const index = loop(Math.min(state.index + 1, tokens.length - 1), (cursor) =>
    skipped.has((tokens[cursor] ?? eof).kind)
      ? again(Math.min(cursor + 1, tokens.length - 1))
      : done(cursor),
  );

  return { ...state, index };
}
