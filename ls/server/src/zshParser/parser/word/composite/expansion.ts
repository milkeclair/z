import type { DelimiterKind } from '../../../../zshGrammar/delimiters';
import type { OperatorKind } from '../../../lexer';
import { areAdjacentTokens } from '../../../source/areAdjacentTokens';
import { findDelimitedTokenEnd } from '../../../source/delimitedTokenEnd';
import type { TokenTextSource } from '../../../source/tokenTextIndex';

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

export function followingExpansionEnd(source: TokenTextSource, index: number): number | null {
  const { tokens } = source;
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

  return kind ? findDelimitedTokenEnd({ source, index: index + 1, kind }) : null;
}
