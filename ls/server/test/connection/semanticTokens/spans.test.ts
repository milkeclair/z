import { describe, expect, test } from 'vitest';
import { programSpans } from '../../../src/connection/semanticTokens/spans';
import { collectFileFacts } from '../../../src/diagnostics/facts';
import { analyzeEmbeddedCode } from '../../../src/embeddedCode';
import { hydrateFixture } from '../../support/hydrateFixture';
import { isolatedResolutionContext } from '../../support/isolatedResolutionContext';

function embedded(content: string) {
  const source = `# $1 [code]: commands\nrun_code() { : }\n${content}`;
  const file = hydrateFixture({
    file: 'example.zsh',
    content: source,
  });
  const { programs } = analyzeEmbeddedCode({
    project: { files: new Map(), targets: new Map() },
    source: {
      file,
      calls: collectFileFacts(file.analysis).calls,
      context: isolatedResolutionContext(),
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
      const commandStart = source.indexOf('print');
      const argumentStart = source.indexOf('value');
      const separatorStart = source.indexOf(';');
      const commentStart = source.indexOf('# comment');

      const spans = programSpans(program, SUFFICIENT_SPAN_LIMIT);

      expect(spans).toMatchObject([
        { start: commandStart, end: commandStart + 'print'.length, type: 'function' },
        { start: commandStart, end: commandStart + 'print'.length, type: 'parameter' },
        { start: argumentStart, end: argumentStart + 'value'.length, type: 'parameter' },
        { start: separatorStart, end: separatorStart + ';'.length, type: 'operator' },
        { start: commentStart, end: commentStart + '# comment'.length, type: 'comment' },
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
