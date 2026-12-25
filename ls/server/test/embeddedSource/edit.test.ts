import { describe, expect, test } from 'vitest';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { codeEditPlan } from '../../src/embeddedSource/edit';
import { decodeLiteral, literalValue } from '../../src/embeddedSource/literal';
import { flattenSourceMap } from '../../src/embeddedSource/sourceMap';
import { hydrateFixture } from '../support/hydrateFixture';
import { requireFirstCommand } from '../support/requireFirstCommand';

function prepare(content: string) {
  const file = hydrateFixture({ file: 'x', content });
  const word = requireFirstCommand(file.analysis.ast.syntax.body).syntax.arguments[0];
  const decoded = decodeLiteral(word);

  if (!decoded) {
    throw new Error('literal required');
  }

  const literal = literalValue(decoded, 'code='.length);
  const document = TextDocument.create('file:///code.zsh', 'shellscript', 1, literal.text);
  const lineStarts = Array.from(Array.from({ length: document.lineCount }).keys(), (line) =>
    document.offsetAt({ line, character: 0 }),
  );
  const map = flattenSourceMap({ word, literal });

  return codeEditPlan(
    {
      word,
      decoded: { literal, prefix: 'code=', lineStarts },
      positions: { root: map, local: map },
    },
    {
      start: { offset: 0, ...document.positionAt(0) },
      end: { offset: literal.text.length, ...document.positionAt(literal.text.length) },
    },
  );
}

describe('codeEditPlan', () => {
  describe('同じ位置に対して候補を挿入する場合', () => {
    test('元の範囲を確定して引用符を含む候補の挿入方法を再利用する', () => {
      const content = "run code='gr'";
      const plan = prepare(content);

      expect(content.slice(plan.range.start.offset, plan.range.end.offset)).toBe('gr');
      expect(plan.insert('greet')).toBe('greet');
      expect(plan.insert("hello'world")).toBe("hello'\\''world");
      expect(plan.insert('another')).toBe('another');
    });

    test('引用方式をまたぐ範囲では同じ単語の範囲に候補ごとの全体の引用を生成する', () => {
      const content = "run code='gr'e";
      const plan = prepare(content);

      expect(content.slice(plan.range.start.offset, plan.range.end.offset)).toBe("code='gr'e");
      expect(plan.insert('greet')).toBe("'code=greet'");
      expect(plan.insert("a'b")).toBe("'code=a'\\''b'");
    });
  });
});
