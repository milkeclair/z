import { expect } from 'vitest';
import { decodeCodeFixture } from './decodeCodeFixture';
import { hydrateFixture } from './hydrateFixture';
import { requireFirstCommand } from './requireFirstCommand';

export function readCodeArgument(content: string) {
  const file = hydrateFixture({ file: 'x', content });

  expect(file.analysis.diagnostics.lexer).toEqual([]);
  const word = requireFirstCommand(file.analysis.ast.syntax.body).syntax.arguments[0];

  return { word, literal: decodeCodeFixture(word) };
}
