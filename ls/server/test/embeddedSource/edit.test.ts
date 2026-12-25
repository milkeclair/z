import { describe, expect, test } from 'vitest';
import { codeEditPlan } from '../../src/embeddedSource/edit';
import { decodeLiteral, literalValue } from '../../src/embeddedSource/literal';
import { createCodeSourceMap } from '../../src/embeddedSource/sourceMap';
import { textLineStarts, textPosition } from '../../src/embeddedSource/textCoordinates';
import { createZshFileHydration } from '../../src/zshHydrator';
import { findAll } from '../../src/zshParser/astTraversal/findAll';

function prepare(content: string) {
  const file = createZshFileHydration({ sourceFile: 'x', file: 'x', content });
  const word = findAll(file.analysis.ast, 'simpleCommand')[0].syntax.arguments[0];
  const decoded = decodeLiteral(word);

  if (!decoded) {
    throw new Error('literal required');
  }

  const literal = literalValue(decoded, 'code='.length);
  const lineStarts = textLineStarts(literal.text);
  const map = createCodeSourceMap({ word, literal });

  return codeEditPlan(
    {
      word,
      decoded: { literal, prefix: 'code=', lineStarts },
      positions: { root: map, local: map },
    },
    { start: textPosition(lineStarts, 0), end: textPosition(lineStarts, literal.text.length) },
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
