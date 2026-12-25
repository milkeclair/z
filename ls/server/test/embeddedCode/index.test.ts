import { describe, expect, test } from 'vitest';
import { createDiagnosticSnapshot } from '../../src/diagnosticSnapshot/create';
import { collectFileFacts } from '../../src/diagnostics/facts';
import { analyzeEmbeddedCode } from '../../src/embeddedCode';
import { createZshFileHydration } from '../../src/zshHydrator';

function input(content: string) {
  const file = createZshFileHydration({
    sourceFile: 'embedded.zsh',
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
      const limits = diagnostics.filter(
        (diagnostic) => diagnostic.code === 'embedded-analysis-limit',
      );

      expect(programs).toHaveLength(2);
      expect(limits).toHaveLength(2);
      expect(limits[0].range.start.line).toBeGreaterThan(limits[1].range.start.line);
    });
  });
});
