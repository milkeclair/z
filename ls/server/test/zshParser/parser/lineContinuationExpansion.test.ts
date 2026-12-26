import { describe, expect, test } from 'vitest';
import { parse, simpleCommandFromItem } from './helper';

describe('Parser.parse', () => {
  describe('行継続を挟んだコマンド置換の本体と位置を保持する場合', () => {
    test('ドル記号の後の行継続を含めて空のコマンド置換を読む', () => {
      const raw = '$\\\n()';
      const result = parse(`print ${raw}`);

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toMatchObject([
        { raw, parts: [{ kind: 'commandSubstitution', raw, body: { items: [] } }] },
      ]);
    });

    test('置換内部のコマンドは行継続後の物理座標を持つ', () => {
      const raw = '$\\\n(echo value)';
      const source = `print ${raw}`;
      const result = parse(source);

      expect(result.diagnostics).toEqual([]);
      const argument = simpleCommandFromItem(result.ast.syntax.body.items[0]).syntax.arguments[0];
      const part = argument.parts[0];

      if (part.kind !== 'commandSubstitution' || !part.body) {
        throw new Error('command substitution body required');
      }

      const command = simpleCommandFromItem(part.body.items[0]);
      expect(part.raw).toBe(raw);
      expect(command.syntax.commandName).toMatchObject({
        value: 'echo',
        range: { start: { offset: source.indexOf('echo'), line: 1, character: 1 } },
      });
      expect(command.syntax.arguments[0].raw).toBe('value');
    });

    test('二重引用内ではドル記号後の行継続を置換開始にしない', () => {
      const raw = '"$\\\n(echo x)"';
      const result = parse(`print ${raw}`);

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments[0].parts).toMatchObject([
        { kind: 'stringLiteral', value: raw },
      ]);
    });

    test('二重引用内ではドル記号後の行継続を波括弧展開にしない', () => {
      const raw = '"$\\\n{name}"';
      const result = parse(`print ${raw}`);

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments[0].parts).toMatchObject([
        { kind: 'stringLiteral', value: raw },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('行継続を挟んだ算術展開とパラメータ展開の場合', () => {
    test('算術展開の開始位置にも行継続を含める', () => {
      const raw = '$\\\n((1+2))';
      const result = parse(`print ${raw}`);

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toMatchObject([
        { raw, parts: [{ kind: 'arithmeticExpansion', raw }] },
      ]);
    });

    test('パラメータ展開の開始位置にも行継続を含める', () => {
      const raw = '$\\\n{name}';
      const result = parse(`print ${raw}`);

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toMatchObject([
        { raw, parts: [{ kind: 'parameterExpansion', raw }] },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('算術展開の二つの開始丸括弧の間に行継続がある場合', () => {
    test('開始丸括弧の間の行継続も算術展開として読み、後続の単語と区別する', () => {
      const raw = '$(\\\n(1+2))';
      const result = parse(`print ${raw} tail`);

      expect(result.diagnostics).toEqual([]);
      expect(result.lexerTokens[3]).toMatchObject({
        kind: 'operator',
        operatorKind: 'arithmeticStart',
        value: '(\\\n(',
        range: {
          start: { offset: 7, line: 0, character: 7 },
          end: { offset: 11, line: 1, character: 1 },
        },
      });
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toMatchObject([
        {
          raw,
          parts: [{ kind: 'arithmeticExpansion', raw, range: { end: { line: 1, character: 6 } } }],
        },
        { raw: 'tail' },
      ]);
    });

    test('二重引用内でも開始丸括弧の間の行継続を算術展開とする', () => {
      const raw = '$(\\\n(1+2))';
      const result = parse(`print "${raw}" tail`);

      expect(result.diagnostics).toEqual([]);
      const command = simpleCommandFromItem(result.ast.syntax.body.items[0]);

      expect(command.syntax.arguments).toMatchObject([
        {
          raw: `"${raw}"`,
          parts: [
            { kind: 'stringLiteral', value: '"' },
            { kind: 'arithmeticExpansion', raw },
            { kind: 'stringLiteral', value: '"' },
          ],
        },
        { raw: 'tail' },
      ]);
    });
  });
});
