import { describe, expect, test } from 'vitest';
import { parse, simpleCommandFromItem } from './helper';

describe('Parser.parse', () => {
  describe('算術展開と置換の括弧を識別する場合', () => {
    test('算術展開の連続する括弧を内部の式として保持する', () => {
      const result = parse('echo $(( ((1)+2) ))');

      expect(result.diagnostics).toEqual([]);
      expect(
        simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0],
      ).toMatchObject({
        raw: '$(( ((1)+2) ))',
        parts: [{ kind: 'arithmeticExpansion', raw: '$(( ((1)+2) ))' }],
      });
    });

    test('隣接する置換とsubshellの閉じ括弧を別の所有者へ渡す', () => {
      const result = parse('(echo $(print x))');

      expect(result.diagnostics).toEqual([]);
      expect(result.ast.syntax.body.items).toHaveLength(1);
      expect(result.ast.syntax.body.items[0].sublist).toMatchObject({
        first: {
          first: {
            kind: 'subshellCommand',
            body: {
              items: [
                {
                  sublist: { first: { first: { syntax: { arguments: [{ raw: '$(print x)' }] } } } },
                },
              ],
            },
          },
        },
      });
    });
  });

  describe('backtickの本体と診断を取得する場合', () => {
    test('未終端backtick内部の診断も元の範囲内に収まる', () => {
      const source = `echo \`printf "`;
      const result = parse(source);

      expect(result.diagnostics.length).toBeGreaterThan(0);
      expect(
        result.diagnostics.every(
          (item) =>
            item.range.start.offset >= 0 &&
            item.range.end.offset <= source.length &&
            item.range.start.offset <= item.range.end.offset,
        ),
      ).toBe(true);
    });

    test('backtickのコマンド置換も本体をASTとして保持する', () => {
      const raw = `\`printf "%s" "a b"\``;
      const result = parse(`echo ${raw}`);

      expect(result.diagnostics).toEqual([]);
      expect(
        simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0],
      ).toMatchObject({
        raw,
        parts: [{ kind: 'commandSubstitution', raw, body: { items: expect.any(Array) } }],
      });
    });
  });

  describe('引用とcaseの終端を区別する場合', () => {
    test('コマンド置換内の二重引用を外側と区別する', () => {
      const source = 'echo "$(printf "%s" "a b")"';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toHaveLength(1);
      const argument = command.syntax.arguments[0];

      expect(argument.raw).toBe(source.slice(5));
      const raw = argument.raw.startsWith('"') ? argument.raw.slice(1, -1) : argument.raw;

      expect(argument.parts).toEqual(
        expect.arrayContaining([expect.objectContaining({ kind: 'commandSubstitution', raw })]),
      );
    });

    test('引用中の閉じ括弧を置換の終端にしない', () => {
      const source = "echo \"$(printf '%s' ')')\"";

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toHaveLength(1);
      const argument = command.syntax.arguments[0];

      expect(argument.raw).toBe(source.slice(5));
      const raw = argument.raw.startsWith('"') ? argument.raw.slice(1, -1) : argument.raw;

      expect(argument.parts).toEqual(
        expect.arrayContaining([expect.objectContaining({ kind: 'commandSubstitution', raw })]),
      );
    });

    test('caseのパターン終端を置換の終端にしない', () => {
      const source = 'echo $(case x in x) print ok;; esac)';

      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toHaveLength(1);
      const argument = command.syntax.arguments[0];

      expect(argument.raw).toBe(source.slice(5));
      const raw = argument.raw.startsWith('"') ? argument.raw.slice(1, -1) : argument.raw;

      expect(argument.parts).toEqual(
        expect.arrayContaining([expect.objectContaining({ kind: 'commandSubstitution', raw })]),
      );
    });
  });
});
