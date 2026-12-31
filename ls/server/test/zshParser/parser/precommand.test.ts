import { describe, expect, test } from 'vitest';
import { parse, simpleCommandFromItem } from './helper';

describe('Parser.parse', () => {
  describe('commandのフラグを読む場合', () => {
    test('commandのoptionはmodifierに入りcommandNameから除外する', () => {
      const command = simpleCommandFromItem(
        parse('command -p typeset foo=bar\n').ast.syntax.body.items[0],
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
      expect(command.syntax.arguments).toMatchObject([{ raw: 'foo=bar' }]);
      expect(command.semantic).toEqual({ role: 'normal' });
    });

    test('commandのフラグを順に読み、未対応のフラグはコマンド名として残す', () => {
      const command = simpleCommandFromItem(
        parse('command -pvV -p -x echo\n').ast.syntax.body.items[0],
      );

      expect(command.syntax.precommandModifiers).toMatchObject([
        { type: 'command', options: [{ name: '-pvV' }, { name: '-p' }] },
      ]);
      expect(command.syntax.commandName?.value).toBe('-x');
      expect(command.syntax.arguments).toMatchObject([{ raw: 'echo' }]);
    });
  });
});

describe('Parser.parse', () => {
  describe('execのオプション値を読む場合', () => {
    test('execの値が欠けたオプションは次行のコマンドを消費しない', () => {
      const result = parse('exec -a\necho after\n');
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.precommandModifiers).toMatchObject([
        { type: 'exec', options: [{ name: '-a', value: null }] },
      ]);
      expect(simpleCommandFromItem(result.ast.syntax.body.items[1]).syntax.commandName?.value).toBe(
        'echo',
      );
    });

    test('execの-aは値を持つoptionとして読む', () => {
      const command = simpleCommandFromItem(
        parse('exec -cl -a shell zsh\n').ast.syntax.body.items[0],
      );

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
  });
});

describe('Parser.parse', () => {
  describe('複数の修飾子が続く場合', () => {
    test('nocorrectは他のprecommand modifierの後ではcommandNameとして読む', () => {
      const command = simpleCommandFromItem(
        parse('command nocorrect echo ok\n').ast.syntax.body.items[0],
      );

      expect(command.syntax.precommandModifiers).toMatchObject([{ type: 'command' }]);
      expect(command.syntax.commandName?.value).toBe('nocorrect');
      expect(command.syntax.arguments).toMatchObject([{ raw: 'echo' }, { raw: 'ok' }]);
    });
  });
});

describe('Parser.parse', () => {
  describe('コマンド修飾子に置換がある場合', () => {
    test('exec -aの置換もWordと本体ASTで保持する', () => {
      const result = parse('exec -a $(print custom) echo ok');

      expect(result.diagnostics).toEqual([]);
      expect(
        simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.precommandModifiers,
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
