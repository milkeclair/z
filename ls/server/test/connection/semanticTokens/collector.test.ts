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
      const collector = spanCollector({
        projection: projection(
          Array.from({ length: 10 }, (_, index) => ({ start: index, end: index + 1 })),
        ),
        textLength: 1,
        maxSpans: 10,
      });

      collector.append({ range: range(0, 10), type: 'comment', priority: 2 });

      expect(collector.result()).toEqual([{ start: 0, end: 8, type: 'comment', priority: 102 }]);
      expect(collector.isFull()).toBe(true);
    });
  });
});
