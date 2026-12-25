import { describe, expect, test } from 'vitest';
import { suppliedArguments } from '../../src/functionResolution/suppliedArguments';
import type { FunctionParameter } from '../../src/zshHydrator/contracts';
import { parse, simpleCommandFromItem } from '../zshParser/parser/helper';

const parameters: readonly FunctionParameter[] = [
  { kind: 'named', name: 'option', optional: false, description: '', code: null },
  { kind: 'positional', position: 1, optional: false, description: '', code: null },
];

describe('suppliedArguments', () => {
  describe('契約の名前付き引数を分類する場合', () => {
    test('名前付き引数の重複を位置引数として数えない', () => {
      const command = simpleCommandFromItem(
        parse('helper option=one option=two text').ast.syntax.body.items[0],
      );

      expect(suppliedArguments(command.syntax.arguments, parameters)).toEqual({
        named: new Set(['option']),
        positional: 1,
      });
    });

    test('契約にない名前の単語は位置引数として扱う', () => {
      const command = simpleCommandFromItem(
        parse('helper unknown=value option=one').ast.syntax.body.items[0],
      );

      expect(suppliedArguments(command.syntax.arguments, parameters)).toEqual({
        named: new Set(['option']),
        positional: 1,
      });
    });

    test('引用された静的な名前も照合する', () => {
      const command = simpleCommandFromItem(parse('helper "option=one"').ast.syntax.body.items[0]);

      expect(suppliedArguments(command.syntax.arguments, parameters)).toEqual({
        named: new Set(['option']),
        positional: 0,
      });
    });

    test('一度だけ走査できる引数列でも重複した名前付き引数を正しく数える', () => {
      const command = simpleCommandFromItem(
        parse('helper option=one text option=two').ast.syntax.body.items[0],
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
