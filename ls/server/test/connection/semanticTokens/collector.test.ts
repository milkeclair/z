import { describe, expect, test } from 'vitest';
import { spanCollector } from '../../../src/connection/semanticTokens/collector';
import type { SourceSpan } from '../../../src/embeddedSource/literalTypes';
import type { SourceRange } from '../../../src/zshParser/source/location';

function projection(spans: readonly SourceSpan[]) {
  return {
    root: {
      origin: { offset: 0, line: 0, character: 0 },
      spans,
      lineStarts: [0],
      start: spans[0].start,
      end: spans[spans.length - 1].end,
    },
    lineStarts: [0],
    depth: 1,
  };
}

function range(start: number, end: number): SourceRange {
  return {
    start: { offset: start, line: 0, character: start },
    end: { offset: end, line: 0, character: end },
  };
}

describe('spanCollector', () => {
  describe('色分けの範囲を元の文書へ戻す場合', () => {
    test('連続しない物理範囲の上限まで出力し、それ以降は追加しない', () => {
      const collector = spanCollector({
        projection: projection([
          { start: 0, end: 1 },
          { start: 2, end: 3 },
        ]),
        textLength: 2,
        maxSpans: 1,
      });

      collector.append({ range: range(0, 2), type: 'keyword', priority: 1 });
      const spans = collector.result();

      expect(collector.isFull()).toBe(true);
      expect(spans).toEqual([{ start: 0, end: 1, type: 'keyword', priority: 101 }]);
      collector.append({ range: range(1, 2), type: 'comment', priority: 2 });
      expect(collector.result()).toEqual(spans);
    });

    test('文字予算より大きい分類は予算の末尾で切り詰める', () => {
      const classifiedLength = 10;
      const budgetEnd = 8;
      const sourceSpans: SourceSpan[] = [];

      for (const offset of Array.from({ length: classifiedLength }).keys()) {
        sourceSpans.push({ start: offset, end: offset + 1 });
      }

      const collector = spanCollector({
        projection: projection(sourceSpans),
        textLength: 1,
        maxSpans: classifiedLength,
      });

      collector.append({ range: range(0, classifiedLength), type: 'comment', priority: 2 });
      const spans = collector.result();

      expect(spans).toEqual([{ start: 0, end: budgetEnd, type: 'comment', priority: 102 }]);
      expect(collector.isFull()).toBe(true);
      collector.append({ range: range(budgetEnd, classifiedLength), type: 'keyword', priority: 1 });
      expect(collector.result()).toEqual(spans);
    });
  });
});
