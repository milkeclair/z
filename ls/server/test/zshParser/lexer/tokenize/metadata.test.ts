import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { tokenize } from './helper';

describe('Lexer.tokenize', () => {
  describe('トークンの付加情報を読み取る場合', () => {
    test('ソースファイル名をトークンと診断に引き継ぐ', () => {
      const sourceFile = 'metadata.zsh';
      const result = tokenize('echo "x', { sourceFile });

      expect(result.tokens).toMatchObject([
        { sourceFile },
        { sourceFile },
        { sourceFile },
        { sourceFile },
      ]);
      expect(result.diagnostics).toMatchObject([{ sourceFile }]);
    });

    test('ソースファイル名が未指定なら空文字列を使う', () => {
      const result = Lexer.tokenize('echo x');

      expect(result.tokens).toMatchObject([
        { sourceFile: '' },
        { sourceFile: '' },
        { sourceFile: '' },
        { sourceFile: '' },
      ]);
      expect(result.diagnostics).toEqual([]);
    });
  });
});

describe('Lexer.tokenize', () => {
  describe('種類固有の情報を読み取る場合', () => {
    test('単語は引用方法を保持し、演算子とhere-documentの情報を持たない', () => {
      const result = Lexer.tokenize("'abc'");
      const word = result.tokens[0];

      expect(word).toMatchObject({ kind: 'word', value: "'abc'", quoteKind: 'single' });
      expect(word).not.toHaveProperty('operatorKind');
      expect(word).not.toHaveProperty('hereDoc');
      expect(word).not.toHaveProperty('quoted');
    });

    test('演算子は演算子の種類だけを保持する', () => {
      const result = Lexer.tokenize('&&');
      const operator = result.tokens[0];

      expect(operator).toMatchObject({ kind: 'operator', operatorKind: 'andIf' });
      expect(operator).not.toHaveProperty('quoteKind');
      expect(operator).not.toHaveProperty('hereDoc');
    });

    test('here-documentの本文と終端は対応する宣言の情報を保持する', () => {
      const result = Lexer.tokenize("cat <<'EOF'\nbody\nEOF\n");
      const prelude = [
        { kind: 'word', value: 'cat' },
        { kind: 'whitespace', value: ' ' },
        { kind: 'operator', value: '<<' },
        { kind: 'word', value: "'EOF'" },
        { kind: 'newline', value: '\n' },
      ];
      const operatorOffset = 4;
      const declaration = {
        operatorOffset,
        delimiter: 'EOF',
        quoted: true,
        stripTabs: false,
        closed: true,
      };

      expect(result.tokens).toMatchObject([
        ...prelude,
        { kind: 'hereDocBody', value: 'body\n', hereDoc: declaration },
        { kind: 'hereDocEnd', value: 'EOF\n', hereDoc: declaration },
        { kind: 'eof', value: '' },
      ]);
      const [body, ending] = result.tokens.slice(prelude.length);

      expect(body).not.toHaveProperty('quoteKind');
      expect(ending).not.toHaveProperty('operatorKind');
    });

    test('空白とEOFは種類固有の追加情報を持たない', () => {
      const result = Lexer.tokenize(' ');
      const [space, eof] = result.tokens;

      expect(space.kind).toBe('whitespace');
      expect(eof.kind).toBe('eof');
      expect(space).not.toHaveProperty('quoteKind');
      expect(eof).not.toHaveProperty('operatorKind');
      expect(eof).not.toHaveProperty('hereDoc');
    });
  });
});
