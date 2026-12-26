import { describe, expect, test, vi } from 'vitest';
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
      const raw = '$(print "hello")';
      const commandEnd = vi.fn().mockReturnValue(raw.length);

      expect(removeWordQuotes({ raw, commandEnd, context: 'word' })).toEqual({
        value: raw,
        quoted: false,
      });
      expect(commandEnd).toHaveBeenCalledExactlyOnceWith(0);
    });
  });
});

describe('removeWordQuotes', () => {
  describe('ANSI引用内のバイト列を文字に復号する場合', () => {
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
  });
});

describe('removeWordQuotes', () => {
  describe('行継続の引用状態を解釈する場合', () => {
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
