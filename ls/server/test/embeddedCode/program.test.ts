import { describe, expect, test } from 'vitest';
import { createCodeProgram } from '../../src/embeddedCode/program';
import { decodeLiteral } from '../../src/embeddedSource/literal';
import { codeRange } from '../../src/embeddedSource/sourceMap';
import type { ListNode } from '../../src/zshParser/ast';
import { hydrateFixture } from '../support/hydrateFixture';
import { rangeFixture } from '../support/rangeFixture';
import { requireFirstCommand } from '../support/requireFirstCommand';

function argument(body: ListNode) {
  const word = requireFirstCommand(body).syntax.arguments[0];
  const source = decodeLiteral(word, 'editing');

  if (!source) {
    throw new Error('コード引数が必要です');
  }

  return { kind: 'code' as const, word, source, prefix: '' };
}

describe('createCodeProgram', () => {
  describe('元文書との位置対応を構築する場合', () => {
    test('入れ子のコードを元文書まで対応付け、親のスコープを保持する', () => {
      const content = 'run "run \'print ok\'"\n';
      const root = hydrateFixture({ file: 'root.zsh', content });
      const parent = createCodeProgram({ root, argument: argument(root.analysis.ast.syntax.body) });
      const child = createCodeProgram({
        root,
        parentProgram: parent,
        argument: argument(parent.document.parsed.analysis.ast.syntax.body),
      });
      const command = requireFirstCommand(child.document.parsed.analysis.ast.syntax.body);

      const range = codeRange(child.embedding.positions.root, command.range);

      expect(child.document.root).toBe(root);
      expect(child.embedding.parent).toBe(parent.embedding);
      expect(child.scope.parent).toBe(parent.scope);
      expect(child.depth).toBe(parent.depth + 1);
      const start = content.indexOf('print ok');

      expect(range).toEqual(rangeFixture(content, { start, end: start + 'print ok'.length }));
    });

    test('コード内の関数を元文書の位置を持つローカル定義として扱う', () => {
      const content = "\n  run 'local_function() { : }'\n";
      const root = hydrateFixture({ file: 'root.zsh', content });
      const program = createCodeProgram({
        root,
        argument: argument(root.analysis.ast.syntax.body),
      });
      const targets = program.scope.targets.get('local_function');

      expect(targets).toHaveLength(1);
      const target = targets?.[0];

      if (!target) {
        throw new Error('コード内の関数が必要です');
      }

      expect(target.location.displayPath).toBe(root.file);
      expect(target.location.isEmbedded).toBe(true);
      const start = content.indexOf('local_function');

      expect(target.location.range).toEqual(
        rangeFixture(content, { start, end: start + 'local_function'.length }),
      );
    });
  });
});

describe('createCodeProgram', () => {
  describe('未完成の引用を解析する場合', () => {
    test('外側が未完成なら内側の完結したコードも診断可能にはしない', () => {
      const root = hydrateFixture({
        file: 'root.zsh',
        content: "run \"run 'print ok'\n",
      });
      const parent = createCodeProgram({ root, argument: argument(root.analysis.ast.syntax.body) });
      const child = createCodeProgram({
        root,
        parentProgram: parent,
        argument: argument(parent.document.parsed.analysis.ast.syntax.body),
      });

      expect(parent.complete).toBe(false);
      expect(child.complete).toBe(false);
    });
  });
});
