import { describe, expect, test } from 'vitest';
import { spanCollector } from '../../../src/connection/semanticTokens/collector';
import { flattenSourceMap } from '../../../src/embeddedSource/sourceMap';
import { rangeFixture } from '../../support/rangeFixture';

type SourceSpan = { readonly start: number; readonly end: number };

function projection(spans: readonly SourceSpan[]) {
  const end = spans[spans.length - 1].end;
  const raw = 'x'.repeat(end);
  const root = flattenSourceMap({
    word: { raw, range: rangeFixture(raw, { start: 0, end }) },
    literal: { spans, end },
  });

  return { root, lineStarts: [0], depth: 1 };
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

      collector.append({
        range: rangeFixture('ab', { start: 0, end: 2 }),
        type: 'keyword',
        priority: 1,
      });
      const spans = collector.result();

      expect(collector.isFull()).toBe(true);
      expect(spans).toEqual([{ start: 0, end: 1, type: 'keyword', priority: 101 }]);
      collector.append({
        range: rangeFixture('ab', { start: 1, end: 2 }),
        type: 'comment',
        priority: 2,
      });
      expect(collector.result()).toEqual(spans);
    });

    test('文字予算より大きい分類は予算の末尾で切り詰める', () => {
      const classifiedLength = 10;
      const budgetEnd = 8;
      const content = 'x'.repeat(classifiedLength);
      const sourceSpans: SourceSpan[] = [];

      for (const offset of Array.from({ length: classifiedLength }).keys()) {
        sourceSpans.push({ start: offset, end: offset + 1 });
      }

      const collector = spanCollector({
        projection: projection(sourceSpans),
        textLength: 1,
        maxSpans: classifiedLength,
      });

      collector.append({
        range: rangeFixture(content, { start: 0, end: classifiedLength }),
        type: 'comment',
        priority: 2,
      });
      const spans = collector.result();

      expect(spans).toEqual([{ start: 0, end: budgetEnd, type: 'comment', priority: 102 }]);
      expect(collector.isFull()).toBe(true);
      collector.append({
        range: rangeFixture(content, { start: budgetEnd, end: classifiedLength }),
        type: 'keyword',
        priority: 1,
      });
      expect(collector.result()).toEqual(spans);
    });
  });
});
