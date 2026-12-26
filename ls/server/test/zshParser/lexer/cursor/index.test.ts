import { describe, expect, test } from 'vitest';
import { advance, advanceCursor, createCursor } from '../../../../src/zshParser/lexer/cursor';

describe('advanceCursor', () => {
  describe('原文のUTF-16位置を進める場合', () => {
    test('CRLFを1改行とし補助平面の文字をUTF-16単位で進める', () => {
      const firstLine = 'a\r\n';
      const next = advanceCursor(createCursor(`${firstLine}🌸`), firstLine.length);
      const advanced = advance(next, '🌸'.length);

      expect(next.position).toEqual({ offset: firstLine.length, line: 1, character: 0 });
      expect(advanced.value).toBe('🌸');
      expect(advanced.cursor.position).toEqual({
        offset: firstLine.length + '🌸'.length,
        line: 1,
        character: '🌸'.length,
      });
    });

    test('EOFを越えて進めず、空の読み取りは元のカーソルを保持する', () => {
      const source = 'a';
      const end = advanceCursor(createCursor(source), source.length);

      expect(advanceCursor(end)).toBe(end);
      expect(advance(end)).toEqual({ value: '', cursor: end });
    });

    test('0文字の読み取りでは原文の内容も位置も変更しない', () => {
      const cursor = createCursor('text');
      expect(advance(cursor, 0)).toEqual({ value: '', cursor });
    });
  });
});
