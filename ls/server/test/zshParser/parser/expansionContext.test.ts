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

      const quoteStart = source.indexOf('"');
      const substitutionStart = source.indexOf('`');

      expect(result.diagnostics).toMatchObject([
        {
          kind: 'unexpectedToken',
          message: 'Unclosed double quote.',
          range: {
            start: { offset: quoteStart, line: 0, character: quoteStart },
            end: { offset: source.length, line: 0, character: source.length },
          },
        },
        {
          kind: 'missingClosingParen',
          message: 'Missing substitution closing parenthesis',
          range: {
            start: { offset: substitutionStart, line: 0, character: substitutionStart },
            end: { offset: source.length, line: 0, character: source.length },
          },
        },
      ]);
    });

    test('backtickのコマンド置換も本体をASTとして保持する', () => {
      const raw = `\`printf "%s" "a b"\``;
      const result = parse(`echo ${raw}`);

      expect(result.diagnostics).toEqual([]);
      const argument = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];

      expect(argument.raw).toBe(raw);
      expect(argument.parts).toHaveLength(1);
      const substitution = argument.parts[0];

      if (substitution.kind !== 'commandSubstitution' || !substitution.body) {
        throw new Error('backtick substitution body required');
      }

      expect(substitution.raw).toBe(raw);
      expect(substitution.body.items).toHaveLength(1);
      const nested = simpleCommandFromItem(substitution.body.items[0]);

      expect(nested.syntax.commandName?.value).toBe('printf');
      expect(nested.syntax.arguments).toMatchObject([{ raw: '"%s"' }, { raw: '"a b"' }]);
    });
  });

  describe('引用とcaseの終端を区別する場合', () => {
    test('コマンド置換内の二重引用を外側と区別する', () => {
      const substitution = '$(printf "%s" "a b")';

      const result = parse(`echo "${substitution}"`);

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toHaveLength(1);
      const argument = command.syntax.arguments[0];

      expect(argument.raw).toBe(`"${substitution}"`);
      expect(argument.parts).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'commandSubstitution', raw: substitution }),
        ]),
      );
    });

    test('引用中の閉じ括弧を置換の終端にしない', () => {
      const substitution = "$(printf '%s' ')')";

      const result = parse(`echo "${substitution}"`);

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toHaveLength(1);
      const argument = command.syntax.arguments[0];

      expect(argument.raw).toBe(`"${substitution}"`);
      expect(argument.parts).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'commandSubstitution', raw: substitution }),
        ]),
      );
    });

    test('caseのパターン終端を置換の終端にしない', () => {
      const substitution = '$(case x in x) print ok;; esac)';

      const result = parse(`echo ${substitution}`);

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toHaveLength(1);
      const argument = command.syntax.arguments[0];

      expect(argument.raw).toBe(substitution);
      expect(argument.parts).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'commandSubstitution', raw: substitution }),
        ]),
      );
    });
  });
});

describe('Parser.parse', () => {
  describe('空のコマンド置換を通常の単語として読む場合', () => {
    test('空のコマンド置換は関数定義でなく引数になる', () => {
      const result = parse('print $()');

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.commandName?.value).toBe('print');
      expect(command.syntax.arguments).toMatchObject([
        { raw: '$()', parts: [{ kind: 'commandSubstitution', raw: '$()', body: { items: [] } }] },
      ]);
    });

    test('空白だけの置換も引数として保持する', () => {
      const result = parse('print $( )');

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toMatchObject([
        { raw: '$( )', parts: [{ kind: 'commandSubstitution', raw: '$( )', body: { items: [] } }] },
      ]);
    });

    test('置換に隣接する通常文字を同じ単語に保持する', () => {
      const result = parse('print prefix$()');

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toMatchObject([
        {
          raw: 'prefix$()',
          parts: [
            { kind: 'stringLiteral', value: 'prefix' },
            { kind: 'commandSubstitution', raw: '$()', body: { items: [] } },
          ],
        },
      ]);
    });
  });
});
