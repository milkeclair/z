import { describe, expect, test } from 'vitest';
import { removeWordQuotes } from '../../../src/zshGrammar/quote/wordQuotes';

function noCommandEnd(): null {
  return null;
}

describe('removeWordQuotes', () => {
  describe('単語の引用を外す場合', () => {
    test('隣接する引用の内容を結合して引用の有無を返す', () => {
      const raw = '\'a\'"b"';

      expect(removeWordQuotes({ raw, commandEnd: noCommandEnd, context: 'word' })).toEqual({
        value: 'ab',
        quoted: true,
      });
    });

    test('展開を評価せず原文のまま残す', () => {
      const raw = '$(print hello)';

      expect(removeWordQuotes({ raw, commandEnd: () => raw.length, context: 'word' })).toEqual({
        value: raw,
        quoted: false,
      });
    });

    test('連続するANSIバイトをUTF-8として復号し、通常のエスケープとの順序を保つ', () => {
      const raw = "$'\\xe6\\xa1\\x9c\\n\\x41'";

      expect(removeWordQuotes({ raw, commandEnd: noCommandEnd, context: 'word' })).toEqual({
        value: '桜\nA',
        quoted: true,
      });
    });

    test('ANSIバイトのBOMを文字として保持する', () => {
      const raw = "$'\\xef\\xbb\\xbf\\x41'";

      expect(removeWordQuotes({ raw, commandEnd: noCommandEnd, context: 'word' })).toEqual({
        value: '\uFEFFA',
        quoted: true,
      });
    });

    test('不正なANSIバイトは置換文字にして残りの引用解除を続ける', () => {
      const raw = String.raw`$'\xff\x41'`;

      expect(removeWordQuotes({ raw, commandEnd: noCommandEnd, context: 'word' })).toEqual({
        value: '\uFFFDA',
        quoted: true,
      });
    });

    test('二重引用では行継続後の波括弧を展開せずドル記号も残さない', () => {
      const raw = '"$\\\n{x}"';

      expect(removeWordQuotes({ raw, commandEnd: noCommandEnd, context: 'word' })).toEqual({
        value: '{x}',
        quoted: true,
      });
    });

    test('引用されていない行継続は引用指定として扱わない', () => {
      const raw = 'a\\\nb';

      expect(removeWordQuotes({ raw, commandEnd: noCommandEnd, context: 'word' })).toEqual({
        value: 'ab',
        quoted: false,
      });
    });
  });
});
