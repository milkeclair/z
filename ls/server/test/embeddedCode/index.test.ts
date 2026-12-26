import { describe, expect, test } from 'vitest';
import { createDiagnosticSnapshot } from '../../src/diagnosticSnapshot/create';
import { collectFileFacts } from '../../src/diagnostics/facts';
import { analyzeEmbeddedCode } from '../../src/embeddedCode';
import { hydrateFixture } from '../support/hydrateFixture';

function input(content: string) {
  const file = hydrateFixture({
    file: 'embedded.zsh',
    content: `# $1 [code]: commands\nrun_code() { : }\n${content}`,
  });

  return {
    project: { files: new Map(), targets: new Map() },
    source: {
      file,
      calls: collectFileFacts(file.analysis).calls,
      context: createDiagnosticSnapshot().context,
    },
  };
}

describe('analyzeEmbeddedCode', () => {
  describe('複数の入れ子のコードを解析する場合', () => {
    test('同じ深さのコードを追加した後、最後のコードから内側を解析する', () => {
      const { project, source } = input(
        'run_code "run_code \'print first\'"\nrun_code "run_code \'print second\'"\n',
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
      const { project, source } = input(
        'run_code "run_code \'print first\'"\nrun_code "run_code \'print second\'"\n',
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
