import { describe, expect, test } from 'vitest';
import { addDiagnostic } from '../../../../src/zshParser/parser/state/diagnostic';
import { parseStateFixture } from '../../../support/parseStateFixture';

describe('addDiagnostic', () => {
  describe('解析中に問題が見つかった場合', () => {
    test('以前の状態を変更せず診断を発生順に保持する', () => {
      const initial = parseStateFixture('echo hi', 'example.zsh');
      const tokens = initial.source.tokens;
      const first = addDiagnostic({
        parseState: initial,
        kind: 'unexpectedToken',
        message: 'first',
        tokens: [tokens[0]],
      });
      const second = addDiagnostic({
        parseState: first,
        kind: 'missingTerminator',
        message: 'second',
        tokens: [tokens[2]],
      });

      const firstLog = first.observations.diagnostics;

      expect(initial.observations.diagnostics).toBeNull();
      expect(firstLog).toEqual({
        collect: expect.any(Function),
        value: [
          {
            kind: 'unexpectedToken',
            message: 'first',
            sourceFile: 'example.zsh',
            range: tokens[0].range,
          },
        ],
        next: null,
      });
      expect(second.observations.diagnostics).toEqual({
        collect: expect.any(Function),
        value: [
          {
            kind: 'missingTerminator',
            message: 'second',
            sourceFile: 'example.zsh',
            range: tokens[2].range,
          },
        ],
        next: firstLog,
      });
      expect(second.observations.diagnostics?.next).toBe(firstLog);
    });

    test('解析停止後は診断を追加せず状態を共有する', () => {
      const initial = parseStateFixture('echo hi', 'example.zsh');
      const stopped = { ...initial, stopped: true };
      const tokens = initial.source.tokens;

      expect(
        addDiagnostic({
          parseState: stopped,
          kind: 'unexpectedToken',
          message: 'ignored',
          tokens: [tokens[0]],
        }),
      ).toBe(stopped);
    });
  });
});
