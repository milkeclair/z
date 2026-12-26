import { describe, expect, test } from 'vitest';
import { advanceTextPosition } from '../../../src/zshParser/source/advanceTextPosition';

describe('advanceTextPosition', () => {
  describe('任意の原文位置から区間を進む場合', () => {
    test('CRLF途中の次の範囲を連続して読む場合も行と列を保つ', () => {
      const text = 'a\r\nb🌸';
      const previous = advanceTextPosition({
        text,
        position: { offset: 0, line: 0, character: 0 },
        end: 2,
      });

      expect(previous).toEqual({ offset: 2, line: 0, character: 2 });
      expect(advanceTextPosition({ text, position: previous, end: text.length })).toEqual({
        offset: text.length,
        line: 1,
        character: 3,
      });
    });

    test('改行を含まない区間では既存の列にUTF-16長を加える', () => {
      expect(
        advanceTextPosition({
          text: 'ab🌸c',
          position: { offset: 2, line: 5, character: 8 },
          end: 4,
        }),
      ).toEqual({ offset: 4, line: 5, character: 10 });
    });
  });
});
