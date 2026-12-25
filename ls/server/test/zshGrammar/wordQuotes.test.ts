import { describe, expect, test } from 'vitest';
import { removeWordQuotes } from '../../src/zshGrammar/wordQuotes';

describe('removeWordQuotes', () => {
  describe('単語の引用を外す場合', () => {
    test('隣接する引用の内容を結合して引用の有無を返す', () => {
      const raw = '\'a\'"b"';

      expect(removeWordQuotes(raw, () => null)).toEqual({ value: 'ab', quoted: true });
    });

    test('展開を評価せず原文のまま残す', () => {
      const raw = '$(print hello)';

      expect(removeWordQuotes(raw, () => raw.length)).toEqual({ value: raw, quoted: false });
    });

    test('引用されていない行継続は引用指定として扱わない', () => {
      const raw = 'a\\\nb';

      expect(removeWordQuotes(raw, () => null)).toEqual({ value: 'ab', quoted: false });
    });
  });
});
