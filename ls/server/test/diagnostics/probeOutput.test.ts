import { describe, expect, test } from 'vitest';
import { probeOutput } from '../../src/diagnostics/probeOutput';

describe('probeOutput', () => {
  describe('標準出力と標準エラーを受信する場合', () => {
    test('両方のストリームを上限に計上し、標準出力だけを保存する', () => {
      const stdoutPrefix = Buffer.from('ab');
      const stderr = Buffer.from('cd');
      const lastByte = Buffer.from('e');
      const output = probeOutput(stdoutPrefix.length + stderr.length + lastByte.length);

      expect(output.append('stdout', stdoutPrefix)).toBe(true);
      expect(output.append('stderr', stderr)).toBe(true);
      expect(output.append('stdout', lastByte)).toBe(true);
      expect(output.append('stdout', Buffer.from('f'))).toBe(false);
      expect(output.text()).toBe('abe');
    });

    test('マルチバイト文字の出力も文字数ではなくバイト数で制限する', () => {
      const encoded = Buffer.from('日本😀');
      const output = probeOutput(encoded.length - 1);

      expect(output.append('stdout', encoded)).toBe(false);
      expect(output.text()).toBe('');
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
