import { again, done, loop } from '../../../../util/loop';
import type { Token } from '../../../lexer';
import { isOperator } from '../../../token';
import { bareWordText } from '../../boundary/bareWord';
import { currentToken } from '../../state/cursor';
import type { ParseState } from '../../state/types';
import { isAssignmentPrefix } from '../../word/assignmentPrefix';

const FunctionKeyword = 'function';

export function startsFunctionDefinition(startState: ParseState): boolean {
  const token = currentToken(startState);

  if (isFunctionKeyword(token)) {
    return true;
  } else {
    return hasShHeader(startState.source.tokens, startState.index);
  }
}

export function isFunctionKeyword(token: Token): boolean {
  return bareWordText(token) === FunctionKeyword;
}

function hasShHeader(tokens: readonly Token[], startIndex: number): boolean {
  const names = readNamePreview(tokens, startIndex);

  if (!names.hasName) {
    return false;
  } else {
    const openIndex = inlineTokenIndex(tokens, names.index);
    const openParen = tokens[openIndex];

    if (!isOperator(openParen, 'leftParen')) {
      return false;
    } else {
      const closeIndex = inlineTokenIndex(tokens, openIndex + 1);

      return isOperator(tokens[closeIndex], 'rightParen');
    }
  }
}

function readNamePreview(
  tokens: readonly Token[],
  index: number,
): { readonly hasName: boolean; readonly index: number } {
  const initial = { index: inlineTokenIndex(tokens, index), hasName: false };

  return loop(initial, (current) => {
    const token = tokens[current.index];

    return token && isNameCandidate(token)
      ? again({ index: inlineTokenIndex(tokens, current.index + 1), hasName: true })
      : done(current);
  });
}

function isNameCandidate(token: Token): boolean {
  return token.kind === 'word' && !isFunctionKeyword(token) && !isAssignmentPrefix(token.value);
}

function inlineTokenIndex(tokens: readonly Token[], index: number): number {
  return loop(index, (cursor) =>
    tokens[cursor]?.kind === 'whitespace' || tokens[cursor]?.kind === 'continuation'
      ? again(cursor + 1)
      : done(cursor),
  );
}
