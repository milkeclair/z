import { describe, expect, test } from 'vitest';
import { ShellEnvironmentProtocol } from '../../src/diagnostics/environmentProtocol';

const separator = String.fromCharCode(0);

describe('ShellEnvironmentProtocol.parse', () => {
  describe('シェル出力を解析する場合', () => {
    test('通常の起動出力を読み飛ばして空白を含む名前を取得する', () => {
      const result = ShellEnvironmentProtocol.parse(
        ['startup\n__ZLS_ENV_V1__', 'command', 'a b', '__ZLS_ENV_END__', ''].join(separator),
      );

      expect(result.kind === 'available' && result.symbols.commands.has('a b')).toBe(true);
    });

    test('toStringを記号表として扱わない', () => {
      const result = ShellEnvironmentProtocol.parse(
        ['__ZLS_ENV_V1__', 'toString', 'x', '__ZLS_ENV_END__', ''].join(separator),
      );

      expect(result).toEqual({ kind: 'unavailable', reason: 'invalid-output' });
    });

    test('constructorを記号表として扱わない', () => {
      const result = ShellEnvironmentProtocol.parse(
        ['__ZLS_ENV_V1__', 'constructor', 'x', '__ZLS_ENV_END__', ''].join(separator),
      );

      expect(result).toEqual({ kind: 'unavailable', reason: 'invalid-output' });
    });

    test('__proto__を記号表として扱わない', () => {
      const result = ShellEnvironmentProtocol.parse(
        ['__ZLS_ENV_V1__', '__proto__', 'x', '__ZLS_ENV_END__', ''].join(separator),
      );

      expect(result).toEqual({ kind: 'unavailable', reason: 'invalid-output' });
    });

    test('開始マーカーのない出力を採用しない', () => {
      expect(ShellEnvironmentProtocol.parse('incomplete')).toEqual({
        kind: 'unavailable',
        reason: 'invalid-output',
      });
    });

    test('終了マーカーがなければ不完全な出力を採用しない', () => {
      const result = ShellEnvironmentProtocol.parse(
        ['__ZLS_ENV_V1__', 'command', 'x', ''].join(separator),
      );

      expect(result).toEqual({ kind: 'unavailable', reason: 'invalid-output' });
    });
  });
});
