import { describe, expect, test } from 'vitest';
import { tokenize } from './helper';

describe('Lexer.tokenize', () => {
  describe('コメントを読み取る場合', () => {
    test('行頭のハッシュからcommentトークンを読む', () => {
      expect(tokenize('# top').tokens).toMatchObject([
        { kind: 'comment', value: '# top' },
        { kind: 'eof', value: '' },
      ]);
    });

    test('水平空白の後のハッシュからcommentトークンを読む', () => {
      expect(tokenize('echo foo # comment').tokens).toMatchObject([
        { kind: 'word', value: 'echo' },
        { kind: 'whitespace', value: ' ' },
        { kind: 'word', value: 'foo' },
        { kind: 'whitespace', value: ' ' },
        { kind: 'comment', value: '# comment' },
        { kind: 'eof', value: '' },
      ]);
    });

    test('commentは改行の手前で止まる', () => {
      expect(tokenize('foo#bar # baz\nx').tokens).toMatchObject([
        { kind: 'word', value: 'foo#bar' },
        { kind: 'whitespace', value: ' ' },
        { kind: 'comment', value: '# baz' },
        { kind: 'newline', value: '\n' },
        { kind: 'word', value: 'x' },
        { kind: 'eof', value: '' },
      ]);
    });

    test('parameter expansion内のハッシュはcommentにしない', () => {
      expect(tokenize(`echo \${#items[@]} && return 1`).tokens).toMatchObject([
        { kind: 'word', value: 'echo' },
        { kind: 'whitespace', value: ' ' },
        { kind: 'word', value: '$' },
        { kind: 'operator', value: '{', operatorKind: 'leftBrace' },
        { kind: 'word', value: '#items[@]' },
        { kind: 'operator', value: '}', operatorKind: 'rightBrace' },
        { kind: 'whitespace', value: ' ' },
        { kind: 'operator', value: '&&', operatorKind: 'andIf' },
        { kind: 'whitespace', value: ' ' },
        { kind: 'word', value: 'return' },
        { kind: 'whitespace', value: ' ' },
        { kind: 'word', value: '1' },
        { kind: 'eof', value: '' },
      ]);
    });
  });
});
