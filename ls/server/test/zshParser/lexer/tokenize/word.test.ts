import { describe, expect, test } from 'vitest';
import { tokenize } from './helper';

const sourceFile = 'words.zsh';

describe('Lexer.tokenize', () => {
  describe('単語を読み取る場合', () => {
    test('引用されていないwordを水平空白で区切る', () => {
      expect(tokenize('echo foo', { sourceFile }).tokens).toEqual([
        {
          kind: 'word',
          value: 'echo',
          range: {
            start: { offset: 0, line: 0, character: 0 },
            end: { offset: 4, line: 0, character: 4 },
          },
          quoteKind: 'none',
          sourceFile,
        },
        {
          kind: 'whitespace',
          value: ' ',
          range: {
            start: { offset: 4, line: 0, character: 4 },
            end: { offset: 5, line: 0, character: 5 },
          },
          sourceFile,
        },
        {
          kind: 'word',
          value: 'foo',
          range: {
            start: { offset: 5, line: 0, character: 5 },
            end: { offset: 8, line: 0, character: 8 },
          },
          quoteKind: 'none',
          sourceFile,
        },
        {
          kind: 'eof',
          value: '',
          range: {
            start: { offset: 8, line: 0, character: 8 },
            end: { offset: 8, line: 0, character: 8 },
          },
          sourceFile,
        },
      ]);
    });

    test('word内のハッシュはcommentにしない', () => {
      expect(tokenize('foo#bar', { sourceFile }).tokens).toEqual([
        {
          kind: 'word',
          value: 'foo#bar',
          range: {
            start: { offset: 0, line: 0, character: 0 },
            end: { offset: 7, line: 0, character: 7 },
          },
          quoteKind: 'none',
          sourceFile,
        },
        {
          kind: 'eof',
          value: '',
          range: {
            start: { offset: 7, line: 0, character: 7 },
            end: { offset: 7, line: 0, character: 7 },
          },
          sourceFile,
        },
      ]);
    });
  });
});
