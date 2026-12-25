import { describe, expect, test } from 'vitest';
import { programSpans } from '../../../src/connection/semanticTokens/spans';
import { emptyDeclarations } from '../../../src/diagnostics/declarations';
import { collectFileFacts } from '../../../src/diagnostics/facts';
import { emptyShellEnvironment } from '../../../src/diagnostics/shellEnvironment';
import { analyzeEmbeddedCode } from '../../../src/embeddedCode';
import { createZshFileHydration } from '../../../src/zshHydrator';

function embedded(content: string) {
  const source = `# $1 [code]: commands\nrun_code() { : }\n${content}`;
  const file = createZshFileHydration({
    sourceFile: 'example.zsh',
    file: 'example.zsh',
    content: source,
  });
  const { programs } = analyzeEmbeddedCode({
    project: { files: new Map(), targets: new Map() },
    source: {
      file,
      calls: collectFileFacts(file.analysis).calls,
      context: {
        declarations: emptyDeclarations(),
        environment: emptyShellEnvironment(),
        projectRoot: '',
      },
    },
  });

  expect(programs).toHaveLength(1);

  return { source, program: programs[0] };
}

const SUFFICIENT_SPAN_LIMIT = 32;

describe('programSpans', () => {
  describe('物理範囲を返す場合', () => {
    test('構文の範囲を先に返し、演算子とコメントを後から追加する', () => {
      const { source, program } = embedded("run_code 'print value; # comment\n'\n");
      const spans = programSpans(program, SUFFICIENT_SPAN_LIMIT);
      expect(spans.map((span) => [source.slice(span.start, span.end), span.type])).toEqual([
        ['print', 'function'],
        ['print', 'parameter'],
        ['value', 'parameter'],
        [';', 'operator'],
        ['# comment', 'comment'],
      ]);
    });
  });

  describe('物理範囲の上限を指定した場合', () => {
    test('上限が0なら範囲を返さない', () => {
      const { program } = embedded("run_code 'print value'\n");
      expect(programSpans(program, 0)).toEqual([]);
    });

    test('上限に達した後の構文やトークンを追加しない', () => {
      const { program } = embedded("run_code 'print value; print next'\n");
      const limit = 3;
      const all = programSpans(program, SUFFICIENT_SPAN_LIMIT);
      expect(all.length).toBeGreaterThan(limit);
      expect(programSpans(program, limit)).toEqual(all.slice(0, limit));
    });
  });
});
