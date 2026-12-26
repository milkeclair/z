import { describe, expect, test } from 'vitest';
import { tokenize } from './helper';

describe('Lexer.tokenize', () => {
  describe('エスケープを読み取る場合', () => {
    test('エスケープされた空白はword内に残す', () => {
      expect(tokenize('a\\ b').tokens).toMatchObject([
        { kind: 'word', value: 'a\\ b', quoteKind: 'backslash' },
        { kind: 'eof', value: '' },
      ]);
    });

    test('エスケープされたハッシュはcommentにしない', () => {
      expect(tokenize('\\#x').tokens).toMatchObject([
        { kind: 'word', value: '\\#x', quoteKind: 'backslash' },
        { kind: 'eof', value: '' },
      ]);
    });

    test('エスケープされたoperatorはoperatorにしない', () => {
      expect(tokenize('\\;').tokens).toMatchObject([
        { kind: 'word', value: '\\;', quoteKind: 'backslash' },
        { kind: 'eof', value: '' },
      ]);
    });

    test('末尾のバックスラッシュもwordとして返す', () => {
      expect(tokenize('abc\\').tokens).toMatchObject([
        { kind: 'word', value: 'abc\\', quoteKind: 'backslash' },
        { kind: 'eof', value: '' },
      ]);
    });
  });
});
