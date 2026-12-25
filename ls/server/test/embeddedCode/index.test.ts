import { describe, expect, test } from 'vitest';
import { createDiagnosticSnapshot } from '../../src/diagnosticSnapshot/snapshot';
import { collectFileFacts } from '../../src/diagnostics/facts';
import { analyzeEmbeddedCode } from '../../src/embeddedCode';
import { createFunctionSnapshot } from '../../src/refreshFunctions/main';
import { createZshFileHydration } from '../../src/zshHydrator';

function input(content: string) {
  const file = createZshFileHydration({
    sourceFile: 'embedded.zsh',
    file: 'embedded.zsh',
    content: `# $1 [code]: commands\nrun_code() { : }\n${content}`,
  });

  return {
    snapshot: createFunctionSnapshot(),
    file,
    calls: collectFileFacts(file.analysis).calls,
    context: createDiagnosticSnapshot().context,
  };
}

describe('analyzeEmbeddedCode', () => {
  describe('複数の入れ子のコードを解析する場合', () => {
    test('同じ深さのコードを追加した後、最後のコードから内側を解析する', () => {
      const { snapshot, file, calls, context } = input(
        'run_code "run_code \'print first\'"\nrun_code "run_code \'print second\'"\n',
      );
      const { programs } = analyzeEmbeddedCode(snapshot, file, calls, context);

      expect(programs.map((program) => program.embedding.decoded.literal.text)).toEqual([
        "run_code 'print first'",
        "run_code 'print second'",
        'print second',
        'print first',
      ]);
    });

    test('深さ上限を超えた診断も解析順に返す', () => {
      const { snapshot, file, calls, context } = input(
        'run_code "run_code \'print first\'"\nrun_code "run_code \'print second\'"\n',
      );
      const { programs, diagnostics } = analyzeEmbeddedCode(snapshot, file, calls, context, {
        maxDepth: 1,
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
