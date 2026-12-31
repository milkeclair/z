import { describe, expect, test } from 'vitest';
import { parse, simpleCommandFromItem } from './helper';

describe('Parser.parse', () => {
  describe('sourceとdotを意味分類する場合', () => {
    test('sourceはsourceのsemanticを持つ', () => {
      const command = simpleCommandFromItem(parse('source somefile\n').ast.syntax.body.items[0]);

      expect(command.semantic).toMatchObject({
        role: 'source',
        source: {
          form: 'source',
          target: {
            kind: 'word',
            raw: 'somefile',
          },
        },
      });
    });

    test('prefix・引数・redirectを構文に残したままsourceの対象を共有する', () => {
      const result = parse('MODE=x builtin source ./script.zsh >log\n');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax).toMatchObject({
        prefixAssignments: [{ target: { name: { value: 'MODE' } } }],
        precommandModifiers: [{ type: 'builtin' }],
        commandName: { value: 'source' },
        arguments: [{ raw: './script.zsh' }],
        redirects: [{ operator: '>', target: { raw: 'log' } }],
      });

      if (command.semantic.role !== 'source') {
        throw new Error('sourceの意味情報ではありません');
      }

      expect(command.semantic.source.target).toBe(command.syntax.arguments[0]);
      expect(result.diagnostics).toEqual([]);
    });

    test('dotはsourceのsemanticを持つ', () => {
      const command = simpleCommandFromItem(parse('. ./somefile\n').ast.syntax.body.items[0]);

      expect(command.semantic).toMatchObject({
        role: 'source',
        source: {
          form: 'dot',
          target: {
            raw: './somefile',
          },
        },
      });
    });
  });
});

describe('Parser.parse', () => {
  describe('宣言コマンドを意味分類する場合', () => {
    test('localはdeclarationのsemanticを持つ', () => {
      const command = simpleCommandFromItem(
        parse('local somevar=$other name\n').ast.syntax.body.items[0],
      );

      expect(command.syntax.arguments).toMatchObject([{ raw: 'somevar=$other' }, { raw: 'name' }]);
      expect(command.semantic).toMatchObject({
        role: 'declaration',
        declaration: {
          kind: 'local',
          syntaxMode: 'reservedWord',
          assignments: [
            {
              kind: 'assign',
              target: { name: { value: 'somevar' } },
              value: {
                value: {
                  raw: '$other',
                },
              },
            },
          ],
          names: [
            {
              value: 'name',
            },
          ],
        },
      });
    });

    test('builtin経由のtypesetはbuiltinInterfaceのdeclarationになる', () => {
      const command = simpleCommandFromItem(
        parse('builtin typeset foo=bar\n').ast.syntax.body.items[0],
      );

      expect(command.syntax.precommandModifiers).toMatchObject([{ type: 'builtin' }]);
      expect(command.semantic).toMatchObject({
        role: 'declaration',
        declaration: {
          kind: 'typeset',
          syntaxMode: 'builtinInterface',
        },
      });
    });

    test('command経由のtypesetはdeclarationにしない', () => {
      const command = simpleCommandFromItem(
        parse('command typeset foo=bar\n').ast.syntax.body.items[0],
      );

      expect(command.syntax.precommandModifiers).toMatchObject([{ type: 'command' }]);
      expect(command.semantic).toEqual({ role: 'normal' });
    });
  });
});
