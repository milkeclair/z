import { describe, expect, test } from 'vitest';
import { listItem } from '../../support/listItem';
import { parse } from './helper';

describe('Parser.parse', () => {
  describe('置換の本体を構築する場合', () => {
    test('Parserの単語解析で置換の本体を構築する', () => {
      const result = parse('print =(print first)=(print second)');
      const argument = listItem(result.ast.syntax.body.items[0]).simple.syntax.arguments[0];

      expect(result.diagnostics).toEqual([]);
      expect(argument.raw).toBe('=(print first)=(print second)');
      expect(argument.parts).toMatchObject([
        {
          kind: 'processSubstitution',
          raw: '=(print first)',
          body: { items: [expect.any(Object)] },
        },
        {
          kind: 'processSubstitution',
          raw: '=(print second)',
          body: { items: [expect.any(Object)] },
        },
      ]);
      const [first, second] = argument.parts;

      if (first.kind !== 'processSubstitution' || second.kind !== 'processSubstitution') {
        throw new Error('process substitutions required');
      }

      expect(listItem(first.body?.items[0]).simple.syntax.arguments).toMatchObject([
        { raw: 'first' },
      ]);
      expect(listItem(second.body?.items[0]).simple.syntax.arguments).toMatchObject([
        { raw: 'second' },
      ]);
    });
  });
});

describe('Parser.parse', () => {
  describe('単語から元の字句を求める場合', () => {
    test('nodeのrangeから元のword tokenを逆引きできる', () => {
      const result = parse('local somevar=$other\n');
      const command = listItem(result.ast.syntax.body.items[0]).simple;

      if (command.semantic.role !== 'declaration') {
        throw new Error('declarationではありません');
      }

      const assignment = command.semantic.declaration.assignments[0];

      if (!assignment.value) {
        throw new Error('assignment value required');
      }

      const originalToken = result.tokens[2];
      const nameTokens = result.tokensInRange(assignment.target.name.range);
      const valueTokens = result.tokensInRange(assignment.value.range);

      expect(originalToken.value).toBe('somevar=$other');
      expect(nameTokens).toHaveLength(1);
      expect(nameTokens[0]).toBe(originalToken);
      expect(valueTokens).toHaveLength(1);
      expect(valueTokens[0]).toBe(originalToken);
    });
  });
});
