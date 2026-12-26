import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { dollarExpansionKind } from '../../../../src/zshParser/parser/boundary/dollarExpansionKind';

describe('dollarExpansionKind', () => {
  describe('ドル記号と区切りが隣接する場合', () => {
    test('コマンド置換の括弧を認識する', () => {
      expect(dollarExpansionKind(Lexer.tokenize('$()').tokens, 0)).toBe('paren');
    });

    test('算術展開の括弧を認識する', () => {
      expect(dollarExpansionKind(Lexer.tokenize('$((1))').tokens, 0)).toBe('arithmetic');
    });

    test('パラメータ展開の括弧を認識する', () => {
      expect(dollarExpansionKind(Lexer.tokenize(`\${name}`).tokens, 0)).toBe('brace');
    });
  });

  describe('ドル記号がリテラルであるか区切りと離れる場合', () => {
    test('単一バックスラッシュでエスケープしたドル記号は展開にしない', () => {
      expect(dollarExpansionKind(Lexer.tokenize('foo\\$()').tokens, 0)).toBeNull();
    });

    test('バックスラッシュ自体をエスケープした後のドル記号は展開にする', () => {
      expect(dollarExpansionKind(Lexer.tokenize('foo\\\\$()').tokens, 0)).toBe('paren');
    });

    test('空白があれば別の区切りとして扱う', () => {
      expect(dollarExpansionKind(Lexer.tokenize('foo$ ()').tokens, 0)).toBeNull();
    });
  });
});
