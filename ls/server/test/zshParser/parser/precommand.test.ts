import { describe, expect, test } from 'vitest';
import { parse, simpleCommandFromItem } from './helper';

describe('Parser.parse', () => {
  describe('コマンド修飾子を解析する場合', () => {
    test('commandのoptionはmodifierに入りcommandNameから除外する', () => {
      const command = simpleCommandFromItem(
        parse('command -p typeset foo=bar\n').ast.body.items[0],
      );

      expect(command.syntax.precommandModifiers).toMatchObject([
        {
          type: 'command',
          options: [
            {
              name: '-p',
              value: null,
            },
          ],
        },
      ]);
      expect(command.syntax.commandName?.value).toBe('typeset');
      expect(command.syntax.arguments.map((argument) => argument.raw)).toEqual(['foo=bar']);
      expect(command.semantic).toEqual({ role: 'normal' });
    });

    test('execの-aは値を持つoptionとして読む', () => {
      const command = simpleCommandFromItem(parse('exec -cl -a shell zsh\n').ast.body.items[0]);

      expect(command.syntax.precommandModifiers).toMatchObject([
        {
          type: 'exec',
          options: [
            {
              name: '-cl',
              value: null,
            },
            {
              name: '-a',
              value: {
                raw: 'shell',
              },
            },
          ],
        },
      ]);
      expect(command.syntax.commandName?.value).toBe('zsh');
    });

    test('nocorrectは他のprecommand modifierの後ではcommandNameとして読む', () => {
      const command = simpleCommandFromItem(parse('command nocorrect echo ok\n').ast.body.items[0]);

      expect(command.syntax.precommandModifiers.map((modifier) => modifier.type)).toEqual([
        'command',
      ]);
      expect(command.syntax.commandName?.value).toBe('nocorrect');
      expect(command.syntax.arguments.map((argument) => argument.raw)).toEqual(['echo', 'ok']);
    });
  });

  describe('コマンド修飾子に置換がある場合', () => {
    test('exec -aの置換もWordと本体ASTで保持する', () => {
      const result = parse('exec -a $(print custom) echo ok');

      expect(result.diagnostics).toEqual([]);
      expect(
        simpleCommandFromItem(result.ast.body.items[0]).syntax.precommandModifiers,
      ).toMatchObject([
        {
          type: 'exec',
          options: [
            {
              name: '-a',
              value: {
                raw: '$(print custom)',
                parts: [{ kind: 'commandSubstitution', body: { items: expect.any(Array) } }],
              },
            },
          ],
        },
      ]);
    });
  });
});
