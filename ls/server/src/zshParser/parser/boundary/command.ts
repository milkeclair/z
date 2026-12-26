import type { OperatorKind, Token } from '../../lexer';
import { listTerminatorType } from './listTerminator';

const CommandBoundaries: ReadonlySet<OperatorKind> = new Set([
  'andIf',
  'orIf',
  'pipe',
  'pipeErr',
  'rightBrace',
  'rightParen',
  'doubleSemicolon',
  'caseFallthrough',
  'caseContinue',
]);

export function isCommandBoundary(token: Token): boolean {
  return (
    token.kind === 'eof' ||
    listTerminatorType(token) !== null ||
    (token.kind === 'operator' && CommandBoundaries.has(token.operatorKind))
  );
}
