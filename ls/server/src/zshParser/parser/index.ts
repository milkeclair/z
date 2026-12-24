import { parse } from './parse';

export const Parser = {
  parse,
};

export type { ParseOptions, ParseResult, ParserDiagnostic } from './parse';
export { tokenAtOffset, tokensInRange } from './tokenTable';
