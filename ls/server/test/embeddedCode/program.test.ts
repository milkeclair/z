import { describe, expect, test } from 'vitest';
import { createCodeProgram } from '../../src/embeddedCode/program';
import { decodeLiteral } from '../../src/embeddedSource/literal';
import { codeRange } from '../../src/embeddedSource/sourceMap';
import { createZshFileHydration, type ZshFileHydration } from '../../src/zshHydrator';
import { findAll } from '../../src/zshParser/astTraversal/findAll';

function argument(file: ZshFileHydration) {
  const word = findAll(file.analysis.ast, 'simpleCommand')[0].syntax.arguments[0];
  const source = decodeLiteral(word, true);

  if (!source) {
    throw new Error('コード引数が必要です');
  }

  return { kind: 'code' as const, word, source, prefix: '' };
}

describe('createCodeProgram', () => {
  describe('元文書との位置対応を構築する場合', () => {
    test('入れ子のコードを元文書まで対応付け、親のスコープを保持する', () => {
      const content = 'run "run \'print ok\'"\n';
      const root = createZshFileHydration({ sourceFile: 'root.zsh', file: 'root.zsh', content });
      const parent = createCodeProgram({ root, argument: argument(root) });
      const child = createCodeProgram({
        root,
        parentProgram: parent,
        argument: argument(parent.document.parsed),
      });
      const command = findAll(child.document.parsed.analysis.ast, 'simpleCommand')[0];

      const range = codeRange(child.embedding.positions.root, command.range);

      expect(child.document.root).toBe(root);
      expect(child.embedding.parent).toBe(parent.embedding);
      expect(child.scope.parent).toBe(parent.scope);
      expect(child.depth).toBe(parent.depth + 1);
      expect(content.slice(range.start.offset, range.end.offset)).toBe('print ok');
    });

    test('コード内の関数を元文書の位置を持つローカル定義として扱う', () => {
      const content = "run 'local_function() { : }'\n";
      const root = createZshFileHydration({ sourceFile: 'root.zsh', file: 'root.zsh', content });
      const program = createCodeProgram({ root, argument: argument(root) });
      const targets = program.scope.targets.get('local_function');

      expect(targets).toHaveLength(1);
      const target = targets?.[0];

      if (!target) {
        throw new Error('コード内の関数が必要です');
      }

      expect(target.location.displayPath).toBe(root.file);
      expect(target.location.isEmbedded).toBe(true);
      expect(target.location.range).toEqual(
        codeRange(program.embedding.positions.root, target.nameNode.range),
      );
      expect(
        content.slice(target.location.range.start.offset, target.location.range.end.offset),
      ).toBe('local_function');
    });
  });

  describe('未完成の引用を解析する場合', () => {
    test('外側が未完成なら内側の完結したコードも診断可能にはしない', () => {
      const root = createZshFileHydration({
        sourceFile: 'root.zsh',
        file: 'root.zsh',
        content: "run \"run 'print ok'\n",
      });
      const parent = createCodeProgram({ root, argument: argument(root) });
      const child = createCodeProgram({
        root,
        parentProgram: parent,
        argument: argument(parent.document.parsed),
      });

      expect(parent.complete).toBe(false);
      expect(child.complete).toBe(false);
    });
  });
});
