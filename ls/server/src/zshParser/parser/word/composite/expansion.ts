import { again, done, loop } from '../../../../util/loop';
import type { DelimiterKind } from '../../../../zshGrammar/delimiters';
import { delimitedEnd } from '../../../../zshGrammar/delimiters';
import type { OperatorKind, Token } from '../../../lexer';
import { areAdjacentTokens } from '../../../source/areAdjacentTokens';

function delimiterForOperator(kind: OperatorKind): DelimiterKind | null {
  switch (kind) {
    case 'leftBrace':
      return 'brace';
    case 'arithmeticStart':
      return 'arithmetic';
    case 'leftParen':
      return 'paren';
    default:
      return null;
  }
}

export function expansionEndAfterWord(tokens: readonly Token[], index: number): number | null {
  const token = tokens[index];
  const next = tokens[index + 1];

  if (
    !token ||
    next?.kind !== 'operator' ||
    !token.value.endsWith('$') ||
    !areAdjacentTokens(token, next)
  ) {
    return null;
  }

  const kind = delimiterForOperator(next.operatorKind);

  return kind ? findDelimitedTokenEnd({ tokens, index: index + 1, kind }) : null;
}

export function findDelimitedTokenEnd({
  tokens,
  index,
  kind,
}: {
  readonly tokens: readonly Token[];
  readonly index: number;
  readonly kind: DelimiterKind;
}): number | null {
  const text = tokens
    .slice(index)
    .map((token) => token.value)
    .join('');
  const end = delimitedEnd(text, 0, kind);

  if (end === null) {
    return null;
  }

  const initial = { index, length: 0 };

  return loop<typeof initial, number | null>(initial, (current) => {
    const token = tokens[current.index];

    if (!token) {
      return done(null);
    }

    const length = current.length + token.value.length;

    return length >= end ? done(current.index) : again({ index: current.index + 1, length });
  });
}
