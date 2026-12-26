export const codeTokenTypes = [
  'function',
  'variable',
  'parameter',
  'keyword',
  'string',
  'comment',
  'number',
  'operator',
] as const;

export type TokenType = (typeof codeTokenTypes)[number];
