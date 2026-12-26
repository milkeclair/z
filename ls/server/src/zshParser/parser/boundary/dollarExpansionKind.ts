import { skipLineContinuations } from '../../../zshGrammar/continuation/lineContinuations';
import type { DelimiterKind } from '../../../zshGrammar/delimiters';
import type { OperatorKind, Token } from '../../lexer';
import { areAdjacentTokens } from '../../source/areAdjacentTokens';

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

function activeDollarSuffix(raw: string): boolean {
  const dollar = raw.lastIndexOf('$');

  if (dollar < 0 || skipLineContinuations(raw, dollar + 1) !== raw.length) {
    return false;
  }

  const backslashes = raw.slice(0, dollar).match(/\\+$/u)?.[0].length ?? 0;

  return backslashes % 2 === 0;
}

/** 非エスケープのドル記号と隣接する区切りを、関数ヘッダーの括弧とは区別する。 */
export function dollarExpansionKind(tokens: readonly Token[], index: number): DelimiterKind | null {
  const token = tokens[index];
  const next = tokens[index + 1];

  if (token?.kind !== 'word' || next?.kind !== 'operator' || !areAdjacentTokens(token, next)) {
    return null;
  }

  return activeDollarSuffix(token.value) ? delimiterForOperator(next.operatorKind) : null;
}
