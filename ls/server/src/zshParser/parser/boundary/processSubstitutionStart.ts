import type { Token } from '../../lexer';
import { areAdjacentTokens } from '../../source/areAdjacentTokens';
import { isOperator } from '../../token';

export function isProcessSubstitutionStart(tokens: readonly Token[], index: number): boolean {
  const token = tokens[index];
  const next = tokens[index + 1];

  return Boolean(
    token &&
      ['<', '>', '='].includes(token.value) &&
      isOperator(next, 'leftParen') &&
      areAdjacentTokens(token, next),
  );
}
