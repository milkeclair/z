import { describe, expect, test } from 'vitest';
import { literalWriter } from '../../src/embeddedSource/literalWriter';

describe('literalWriter', () => {
  describe('物理位置を復号結果に対応付ける場合', () => {
    test('非BMP文字に同じ原文範囲をUTF-16単位で記録する', () => {
      const writer = literalWriter();
      const source = { start: 1, end: 11 };

      writer.append({ text: '😀', source });
      const first = writer.finish(false);

      expect(first).toEqual({ text: '😀', spans: [source, source], end: 11 });
      writer.append({ text: 'a', source: { start: 11, end: 12 } });
      expect(first).toEqual({ text: '😀', spans: [source, source], end: 11 });
      expect(writer.finish(false)?.text).toBe('😀a');
    });

    test('複数のANSIバイトから得られた文字は最初から最後までの原文範囲に対応付ける', () => {
      const writer = literalWriter();

      writer.appendByte({ value: 0xe6, start: 2, end: 6 });
      writer.appendByte({ value: 0x97, start: 6, end: 10 });
      writer.appendByte({ value: 0xa5, start: 10, end: 14 });

      expect(writer.flushBytes()).toBe(true);
      expect(writer.finish(false)).toEqual({
        text: '日',
        spans: [{ start: 2, end: 14 }],
        end: 14,
      });
    });

    test('不正なUTF-8のバイト列は復号結果にしない', () => {
      const writer = literalWriter();

      writer.appendByte({ value: 0xff, start: 2, end: 6 });

      expect(writer.flushBytes()).toBe(false);
      expect(writer.finish(false)).toBeNull();
    });
  });
});
