import { tokenize } from './tokenize';

export const Lexer = {
  tokenize,
};

export type { SourcePosition, SourceRange } from '../source/location';
export type {
  OperatorKind,
  QuoteKind,
  Token,
  TokenizeOptions,
} from '../token';
export type { Cursor } from './cursor';
export { advance, createCursor, current, eof, position, startsWith } from './cursor';
export type { LexerDiagnostic } from './diagnostic';
export type { TokenizeResult } from './tokenize';
