import { readDecimal } from '../../../zshGrammar/decimal';
import { readVariableName } from '../../../zshGrammar/variableName';
import type { Token } from '../../lexer';
import { areAdjacentTokens } from '../../source/areAdjacentTokens';
import { isOperator } from '../../token';

const bracedNameWidth = 3;

/** リダイレクト演算子に隣接する数値または {変数名} の字句数を返す。 */
export function descriptorWidth(tokens: readonly Token[], index: number): number {
  const first = tokens[index];
  const next = tokens[index + 1];

  if (first?.kind === 'word' && isOperator(next, 'redirect') && areAdjacentTokens(first, next)) {
    return readDecimal(first.value) === first.value.length ? 1 : 0;
  }

  if (!isOperator(first, 'leftBrace') || next?.kind !== 'word') {
    return 0;
  }

  const close = tokens[index + 2];
  const operator = tokens[index + bracedNameWidth];

  if (
    readVariableName(next.value) === next.value.length &&
    isOperator(close, 'rightBrace') &&
    isOperator(operator, 'redirect') &&
    areAdjacentTokens(first, next) &&
    areAdjacentTokens(next, close) &&
    areAdjacentTokens(close, operator)
  ) {
    return bracedNameWidth;
  }

  return 0;
}
