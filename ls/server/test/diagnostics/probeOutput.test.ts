import { describe, expect, test } from 'vitest';
import { probeOutput } from '../../src/diagnostics/probeOutput';

describe('probeOutput', () => {
  describe('標準出力と標準エラーを受信する場合', () => {
    test('両方のストリームを上限に計上し、標準出力だけを保存する', () => {
      const output = probeOutput(5);

      expect(output.append('stdout', Buffer.from('ab'))).toBe(true);
      expect(output.append('stderr', Buffer.from('cd'))).toBe(true);
      expect(output.append('stdout', Buffer.from('e'))).toBe(true);
      expect(output.append('stdout', Buffer.from('f'))).toBe(false);
      expect(output.text()).toBe('abe');
    });

    test('UTF-8文字の途中で分割された出力を連結してから復号する', () => {
      const encoded = Buffer.from('日本😀');
      const output = probeOutput(encoded.length);

      expect(output.append('stdout', encoded.subarray(0, 2))).toBe(true);
      expect(output.append('stdout', encoded.subarray(2))).toBe(true);
      expect(output.text()).toBe('日本😀');
    });
  });
});
