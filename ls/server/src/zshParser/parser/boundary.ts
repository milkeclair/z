import type { OperatorKind, Token } from '../lexer';

const CommandTerminators: ReadonlySet<OperatorKind> = new Set([
  'semicolon',
  'background',
  'backgroundPipe',
  'backgroundBang',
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
    token.kind === 'newline' ||
    (token.kind === 'operator' && CommandTerminators.has(token.operatorKind))
  );
}
