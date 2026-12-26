import { describe, expect, test } from 'vitest';
import { suppliedArguments } from '../../src/functionResolution/suppliedArguments';
import { parameterFixture } from '../support/parameterFixture';
import { parseSource } from '../support/parseSource';
import { requireFirstCommand } from '../support/requireFirstCommand';

const parameters = [
  parameterFixture({ kind: 'named', name: 'option' }),
  parameterFixture({ kind: 'positional', position: 1 }),
];

describe('suppliedArguments', () => {
  describe('契約の名前付き引数を分類する場合', () => {
    test('名前付き引数の重複を位置引数として数えない', () => {
      const command = requireFirstCommand(
        parseSource('helper option=one option=two text').ast.syntax.body,
      );

      expect(suppliedArguments(command.syntax.arguments, parameters)).toEqual({
        named: new Set(['option']),
        positional: 1,
      });
    });

    test('契約にない名前の単語は位置引数として扱う', () => {
      const command = requireFirstCommand(
        parseSource('helper unknown=value option=one').ast.syntax.body,
      );

      expect(suppliedArguments(command.syntax.arguments, parameters)).toEqual({
        named: new Set(['option']),
        positional: 1,
      });
    });

    test('引用された静的な名前も照合する', () => {
      const command = requireFirstCommand(parseSource('helper "option=one"').ast.syntax.body);

      expect(suppliedArguments(command.syntax.arguments, parameters)).toEqual({
        named: new Set(['option']),
        positional: 0,
      });
    });

    test('一度だけ走査できる引数列でも重複した名前付き引数を正しく数える', () => {
      const command = requireFirstCommand(
        parseSource('helper option=one text option=two').ast.syntax.body,
      );
      const words = command.syntax.arguments.values();

      expect(suppliedArguments(words, parameters)).toEqual({
        named: new Set(['option']),
        positional: 1,
      });
      expect(words.next().done).toBe(true);
    });
  });
});
