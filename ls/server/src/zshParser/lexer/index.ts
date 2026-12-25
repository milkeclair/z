import { tokenize } from './tokenize';

export const Lexer = {
  tokenize,
};

export type {
  OperatorKind,
  QuoteKind,
  Token,
} from '../token';
export type { LexerDiagnostic } from './diagnostic';
