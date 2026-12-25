import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { collectDiagnostics } from '../../../../src/zshParser/parser/diagnostic';
import { createParseState } from '../../../../src/zshParser/parser/state/create';
import { addDiagnostic } from '../../../../src/zshParser/parser/state/diagnostic';

describe('addDiagnostic', () => {
  describe('解析中に問題が見つかった場合', () => {
    test('以前の状態を変更せず診断を発生順に保持する', () => {
      const tokens = Lexer.tokenize('echo hi', { sourceFile: 'example.zsh' }).tokens;
      const initial = createParseState(tokens);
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

      expect(collectDiagnostics(initial.observations.diagnostics)).toEqual([]);
      expect(collectDiagnostics(first.observations.diagnostics)).toMatchObject([
        { message: 'first', range: tokens[0].range },
      ]);
      expect(collectDiagnostics(second.observations.diagnostics)).toMatchObject([
        { message: 'first', sourceFile: 'example.zsh', range: tokens[0].range },
        { message: 'second', sourceFile: 'example.zsh', range: tokens[2].range },
      ]);
    });

    test('解析停止後は診断を追加せず状態を共有する', () => {
      const tokens = Lexer.tokenize('echo hi', { sourceFile: 'example.zsh' }).tokens;
      const stopped = { ...createParseState(tokens), stopped: true };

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
