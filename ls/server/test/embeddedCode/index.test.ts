import { describe, expect, test } from 'vitest';
import { analyzeEmbeddedCode } from '../../src/embeddedCode';
import { embeddedCallsFixture } from '../support/embeddedCallsFixture';

describe('analyzeEmbeddedCode', () => {
  describe('複数の入れ子のコードを解析する場合', () => {
    test('同じ深さのコードを追加した後、最後のコードから内側を解析する', () => {
      const { project, source } = embeddedCallsFixture(
        'run_code "run_code \'print first\'"\nrun_code "run_code \'print second\'"\n',
        'embedded.zsh',
      );
      const { programs } = analyzeEmbeddedCode({ project, source });

      expect(programs).toMatchObject([
        { embedding: { decoded: { literal: { text: "run_code 'print first'" } } } },
        { embedding: { decoded: { literal: { text: "run_code 'print second'" } } } },
        { embedding: { decoded: { literal: { text: 'print second' } } } },
        { embedding: { decoded: { literal: { text: 'print first' } } } },
      ]);
    });

    test('深さ上限を超えた診断も解析順に返す', () => {
      const { project, source } = embeddedCallsFixture(
        'run_code "run_code \'print first\'"\nrun_code "run_code \'print second\'"\n',
        'embedded.zsh',
      );
      const { programs, diagnostics } = analyzeEmbeddedCode({
        project,
        source,
        limits: { maxDepth: 1 },
      });
      expect(programs).toHaveLength(2);
      const prefix = 'run_code "run_code ';
      const start = prefix.length;

      expect(diagnostics).toMatchObject([
        {
          code: 'embedded-analysis-limit',
          range: {
            start: { line: 3, character: start },
            end: { line: 3, character: start + "'print second'".length },
          },
        },
        {
          code: 'embedded-analysis-limit',
          range: {
            start: { line: 2, character: start },
            end: { line: 2, character: start + "'print first'".length },
          },
        },
      ]);
    });
  });
});
