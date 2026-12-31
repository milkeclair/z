import { describe, expect, test } from 'vitest';
import { createCursor } from '../../../../../src/zshParser/lexer/cursor';
import { readTextWhile } from '../../../../../src/zshParser/lexer/tokenize/reader/text';

function beforeSpace(character: string) {
  return character !== ' ';
}

describe('readTextWhile', () => {
  describe('連続した原文の区間を読む場合', () => {
    test('終了条件の文字を含めず、その文字の直前までの原文を返す', () => {
      const source = '🌸定義 text';
      const result = readTextWhile({
        cursor: createCursor(source),
        shouldContinue: beforeSpace,
      });

      expect(result.value).toBe('🌸定義');
      expect(result.cursor.position.offset).toBe('🌸定義'.length);
      expect(result.cursor.character).toBe(' ');
    });
  });
});
