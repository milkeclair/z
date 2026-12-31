import { describe, expect, test } from 'vitest';
import { tokenize } from './helper';

describe('Lexer.tokenize', () => {
  describe('引用の種類を判別する場合', () => {
    test('一重引用符を区切り文字ごとwordとして読む', () => {
      expect(tokenize("'abc'").tokens).toMatchObject([
        { kind: 'word', value: "'abc'", quoteKind: 'single' },
        { kind: 'eof', value: '' },
      ]);
    });

    test('二重引用符内の空白をwordの一部として読む', () => {
      expect(tokenize('"a b"').tokens).toMatchObject([
        { kind: 'word', value: '"a b"', quoteKind: 'double' },
        { kind: 'eof', value: '' },
      ]);
    });

    test('ドル付き一重引用符をwordとして読む', () => {
      expect(tokenize("$'\\n'").tokens).toMatchObject([
        { kind: 'word', value: "$'\\n'", quoteKind: 'dollarSingle' },
        { kind: 'eof', value: '' },
      ]);
    });

    test('複数種類の引用符を含むwordはmixedとして読む', () => {
      expect(tokenize("a\"b\"'c'$'d'").tokens).toMatchObject([
        { kind: 'word', value: "a\"b\"'c'$'d'", quoteKind: 'mixed' },
        { kind: 'eof', value: '' },
      ]);
    });

    test('引用符内の特殊記号はcommentやoperatorにしない', () => {
      expect(tokenize('"a;b # c"').tokens).toMatchObject([
        { kind: 'word', value: '"a;b # c"', quoteKind: 'double' },
        { kind: 'eof', value: '' },
      ]);
    });
  });
});

describe('Lexer.tokenize', () => {
  describe('引用の終端がない場合', () => {
    test('未終了の二重引用符はwordと診断を返す', () => {
      const result = tokenize('"x');

      expect(result.tokens).toMatchObject([
        { kind: 'word', value: '"x', quoteKind: 'double' },
        { kind: 'eof', value: '' },
      ]);
      expect(result.diagnostics).toEqual([
        {
          kind: 'unclosedQuote',
          message: 'Unclosed double quote.',
          range: {
            start: { offset: 0, line: 0, character: 0 },
            end: { offset: 2, line: 0, character: 2 },
          },
          quoteKind: 'double',
          sourceFile: 'test.zsh',
        },
      ]);
    });

    test('未終了の一重引用符はwordと診断を返す', () => {
      const result = tokenize("'x");

      expect(result.tokens).toMatchObject([
        { kind: 'word', value: "'x", quoteKind: 'single' },
        { kind: 'eof', value: '' },
      ]);
      expect(result.diagnostics).toEqual([
        {
          kind: 'unclosedQuote',
          message: 'Unclosed single quote.',
          range: {
            start: { offset: 0, line: 0, character: 0 },
            end: { offset: 2, line: 0, character: 2 },
          },
          quoteKind: 'single',
          sourceFile: 'test.zsh',
        },
      ]);
    });
  });
});

describe('Lexer.tokenize', () => {
  describe('ANSI引用の終端がない場合', () => {
    test('未終了のドル付き一重引用符はwordと診断を返す', () => {
      const result = tokenize("$'x");

      expect(result.tokens).toMatchObject([
        { kind: 'word', value: "$'x", quoteKind: 'dollarSingle' },
        { kind: 'eof', value: '' },
      ]);
      expect(result.diagnostics).toEqual([
        {
          kind: 'unclosedQuote',
          message: 'Unclosed dollarSingle quote.',
          range: {
            start: { offset: 0, line: 0, character: 0 },
            end: { offset: 3, line: 0, character: 3 },
          },
          quoteKind: 'dollarSingle',
          sourceFile: 'test.zsh',
        },
      ]);
    });
  });
});
