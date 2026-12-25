import { describe, expect, test } from 'vitest';
import { commandDispatch } from '../../src/shellSemantics/commandDispatch';
import { parse, simpleCommandFromItem } from '../zshParser/parser/helper';

describe('commandDispatch', () => {
  describe('コマンドの修飾子を解析する場合', () => {
    test('execとnoglobだけでは関数の解決を妨げない', () => {
      const command = simpleCommandFromItem(parse('exec noglob helper').ast.syntax.body.items[0]);
      expect(commandDispatch(command.syntax.precommandModifiers)).toEqual({
        mode: 'default',
        inspect: false,
        defaultPath: false,
      });
    });

    test('commandの照会と既定PATHの指定を区別する', () => {
      const command = simpleCommandFromItem(parse('command -pv helper').ast.syntax.body.items[0]);
      expect(commandDispatch(command.syntax.precommandModifiers)).toEqual({
        mode: 'command',
        inspect: true,
        defaultPath: true,
      });
    });

    test('builtinの制限をcommandより優先する', () => {
      const command = simpleCommandFromItem(
        parse('builtin command -p helper').ast.syntax.body.items[0],
      );
      expect(commandDispatch(command.syntax.precommandModifiers)).toEqual({
        mode: 'builtin',
        inspect: false,
        defaultPath: true,
      });
    });
  });
});
