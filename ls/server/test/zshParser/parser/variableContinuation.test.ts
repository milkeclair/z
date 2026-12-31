import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { wordSpelling } from '../../support/wordSpelling';
import { parse } from './helper';

// 位置の異なる行継続を含んでも、二重引用の原文と論理名を同時に保持する。
function expectQuotedVariable(raw: string): void {
  const result = parse(`print "${raw}"`);
  const word = listItem(result.ast.syntax.body.items[0]).simple.syntax.arguments[0];

  expect(result.diagnostics).toEqual([]);
  expect(word.parts[1]).toMatchObject({ kind: 'variableReference', raw, name: { value: 'name' } });
  expect(wordSpelling(word.parts)).toBe(`"${raw}"`);
}

describe('Parser.parse', () => {
  describe('行継続を含む変数参照の場合', () => {
    test('ドル記号の後の行継続と変数名の物理位置を保持する', () => {
      const raw = '$\\\nname';
      const result = parse(`print ${raw}`);
      const word = listItem(result.ast.syntax.body.items[0]).simple.syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(word.parts).toMatchObject([
        {
          kind: 'variableReference',
          raw,
          range: {
            start: { offset: 6, line: 0, character: 6 },
            end: { offset: 13, line: 1, character: 4 },
          },
          name: {
            value: 'name',
            range: {
              start: { offset: 9, line: 1, character: 0 },
              end: { offset: 13, line: 1, character: 4 },
            },
          },
        },
      ]);
      expect(wordSpelling(word.parts)).toBe(raw);
    });

    test('二重引用内ではドル記号後の行継続を越えて通常の変数名を読む', () => {
      expectQuotedVariable('$\\\nname');
    });

    test('変数名内の行継続も原文と論理名を区別する', () => {
      expectQuotedVariable('$na\\\nme');
    });

    test('代入の値を分離しても行継続と後続の文字を失わない', () => {
      const raw = '$na\\\nme:suffix';
      const result = parse(`local output=${raw}`);
      const command = listItem(result.ast.syntax.body.items[0]).simple;

      expect(result.diagnostics).toEqual([]);
      expect(command.semantic).toMatchObject({
        role: 'declaration',
        declaration: {
          assignments: [
            {
              value: {
                value: {
                  raw,
                  parts: [
                    { kind: 'variableReference', raw: '$na\\\nme', name: { value: 'name' } },
                    { kind: 'stringLiteral', value: ':suffix' },
                  ],
                },
              },
            },
          ],
        },
      });
    });
  });
});
