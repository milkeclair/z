import { describe, expect, test } from 'vitest';
import { createCursor } from '../../../../../../src/zshParser/lexer/cursor';
import { isWordBoundary } from '../../../../../../src/zshParser/lexer/tokenize/reader/boundary';
import { readWord } from '../../../../../../src/zshParser/lexer/tokenize/reader/word';

describe('readWord', () => {
  describe('位置の進行から原文の単語を生成する場合', () => {
    test('引用とエスケープが混在する語は原文と引用種別を保つ', () => {
      const word = "ab\\ c'd'";
      const result = readWord({
        sourceFile: 'fixture.zsh',
        cursor: createCursor(`${word} rest`),
        isWordBoundary,
      });

      expect(result.value.token).toMatchObject({ value: word, quoteKind: 'mixed' });
      expect(result.value.diagnostics).toEqual([]);
      expect(result.cursor.position.offset).toBe(word.length);
    });

    test('閉じていない引用ではEOFまでの原文と診断を返す', () => {
      const word = "a'unfinished";
      const result = readWord({
        sourceFile: 'fixture.zsh',
        cursor: createCursor(word),
        isWordBoundary,
      });

      expect(result.value.token).toMatchObject({ value: word });
      expect(result.value.diagnostics).toHaveLength(1);
      expect(result.cursor.position.offset).toBe(word.length);
    });
  });
});
