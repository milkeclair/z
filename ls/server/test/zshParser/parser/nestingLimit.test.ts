import { describe, expect, test } from 'vitest';
import { parse } from './helper';

describe('Parser.parse', () => {
  describe('入れ子の処理上限に達する場合', () => {
    test('置換の処理上限が外側へ伝わり、後続をUnknownとして保持する', () => {
      const substitutionDepth = 100;
      const expression = `${'echo $('.repeat(substitutionDepth)}true${')'.repeat(substitutionDepth)}`;
      const result = parse(`${expression}\necho after\n${expression}`);

      expect(result.diagnostics).toMatchObject([{ kind: 'nestingLimitExceeded' }]);
      expect(result.ast.syntax.body.items.at(-1)?.sublist.kind).toBe('unknown');
    });

    test('alwaysの連鎖にも入れ子上限を適用する', () => {
      const chainedClauses = 5000;
      const source = `{ : }${' always { : }'.repeat(chainedClauses)}`;
      const result = parse(source);

      expect(result.diagnostics).toMatchObject([{ kind: 'nestingLimitExceeded' }]);
      expect(result.ast.syntax.eof.range.end.offset).toBe(source.length);
    });

    test('既定の入れ子上限より下では全体を解析し、上限で一件の診断へ切り替える', () => {
      const defaultNestingLimit = 64;
      const belowLimit = defaultNestingLimit - 1;
      const accepted = `${'{ '.repeat(belowLimit)}true${'; }'.repeat(belowLimit)}`;
      const rejected = `${'{ '.repeat(defaultNestingLimit)}true${'; }'.repeat(defaultNestingLimit)}`;

      expect(parse(accepted).diagnostics).toEqual([]);
      expect(parse(rejected).diagnostics).toMatchObject([{ kind: 'nestingLimitExceeded' }]);
    });

    test('過度な文法の入れ子を処理上限診断と部分ASTへ変換する', () => {
      const excessiveDepth = 1000;
      const source = `${'{ '.repeat(excessiveDepth)}echo ok${'; }'.repeat(excessiveDepth)}`;
      const result = parse(source);

      expect(result.diagnostics).toMatchObject([{ kind: 'nestingLimitExceeded' }]);
      expect(result.ast.syntax.eof.range.end.offset).toBe(source.length);
    });
  });
});
