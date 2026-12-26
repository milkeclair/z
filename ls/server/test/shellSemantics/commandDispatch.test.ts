import { describe, expect, test } from 'vitest';
import { commandDispatch } from '../../src/shellSemantics/commandDispatch';
import { parseSource } from '../support/parseSource';
import { requireFirstCommand } from '../support/requireFirstCommand';

describe('commandDispatch', () => {
  describe('コマンドの修飾子を解析する場合', () => {
    test('execとnoglobだけでは関数の解決を妨げない', () => {
      const command = requireFirstCommand(parseSource('exec noglob helper').ast.syntax.body);
      expect(commandDispatch(command.syntax.precommandModifiers)).toEqual({
        mode: 'default',
        inspect: false,
        defaultPath: false,
      });
    });

    test('commandの照会と既定PATHの指定を区別する', () => {
      const command = requireFirstCommand(parseSource('command -pv helper').ast.syntax.body);
      expect(commandDispatch(command.syntax.precommandModifiers)).toEqual({
        mode: 'command',
        inspect: true,
        defaultPath: true,
      });
    });

    test('builtinの制限をcommandより優先する', () => {
      const command = requireFirstCommand(parseSource('builtin command -p helper').ast.syntax.body);
      expect(commandDispatch(command.syntax.precommandModifiers)).toEqual({
        mode: 'builtin',
        inspect: false,
        defaultPath: true,
      });
    });
  });
});
