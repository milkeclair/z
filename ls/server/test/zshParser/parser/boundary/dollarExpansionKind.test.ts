import { describe, expect, test } from 'vitest';
import { dollarExpansionKind } from '../../../../src/zshParser/parser/boundary/dollarExpansionKind';
import { rangeFixture } from '../../../support/rangeFixture';

const Paren = { value: '(', kind: 'leftParen' } as const;

/** 先行する単語と区切りの物理位置を、Lexerとは独立した期待入力として用意する。 */
function tokenPair(
  word: string,
  {
    value,
    kind,
    gap = '',
  }: {
    readonly value: string;
    readonly kind: 'leftParen' | 'leftBrace' | 'arithmeticStart';
    readonly gap?: string;
  },
) {
  const content = word + gap + value;
  const opening = word.length + gap.length;
  const quoteKind = word.includes('\\') ? 'backslash' : 'none';

  return [
    {
      kind: 'word',
      value: word,
      sourceFile: '',
      quoteKind,
      range: rangeFixture(content, { start: 0, end: word.length }),
    },
    {
      kind: 'operator',
      value,
      sourceFile: '',
      operatorKind: kind,
      range: rangeFixture(content, { start: opening, end: content.length }),
    },
  ] as const;
}

describe('dollarExpansionKind', () => {
  describe('ドル記号と区切りが隣接する場合', () => {
    test('コマンド置換の括弧を認識する', () => {
      expect(dollarExpansionKind(tokenPair('$', Paren), 0)).toBe('paren');
    });

    test('行継続の後の括弧も隣接する展開にする', () => {
      expect(dollarExpansionKind(tokenPair('$\\\n', Paren), 0)).toBe('paren');
    });

    test('算術展開の括弧を認識する', () => {
      expect(dollarExpansionKind(tokenPair('$', { value: '((', kind: 'arithmeticStart' }), 0)).toBe(
        'arithmetic',
      );
    });

    test('パラメータ展開の括弧を認識する', () => {
      expect(dollarExpansionKind(tokenPair('$', { value: '{', kind: 'leftBrace' }), 0)).toBe(
        'brace',
      );
    });
  });

  describe('ドル記号がリテラルであるか区切りと離れる場合', () => {
    test('単一バックスラッシュでエスケープしたドル記号は展開にしない', () => {
      expect(dollarExpansionKind(tokenPair('foo\\$', Paren), 0)).toBeNull();
    });

    test('バックスラッシュ自体をエスケープした後のドル記号は展開にする', () => {
      expect(dollarExpansionKind(tokenPair('foo\\\\$', Paren), 0)).toBe('paren');
    });

    test('配列で隣接していても物理座標に間隔があれば展開にしない', () => {
      expect(dollarExpansionKind(tokenPair('foo$', { ...Paren, gap: ' ' }), 0)).toBeNull();
    });
  });
});
