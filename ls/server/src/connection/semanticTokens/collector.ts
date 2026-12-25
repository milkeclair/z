import { type CodeSourceMap, codeRanges } from '../../embeddedSource/sourceMap';
import { textPosition } from '../../embeddedSource/textCoordinates';
import type { Classified, Span } from './types';

type Projection = {
  readonly root: CodeSourceMap;
  readonly lineStarts: readonly number[];
  readonly depth: number;
};

export type SpanCollector = {
  readonly append: (classified: Classified) => void;
  readonly isFull: () => boolean;
  readonly result: () => readonly Span[];
};

const EMBEDDING_PRIORITY_STRIDE = 100;
const TEXT_BUDGET_FACTOR = 8;

/** プログラムごとの上限と元文書への位置変換を一回の収集処理に閉じる。 */
export function spanCollector({
  projection,
  textLength,
  maxSpans,
}: {
  readonly projection: Projection;
  readonly textLength: number;
  readonly maxSpans: number;
}): SpanCollector {
  const spans: Span[] = [];
  const budget = { remainingText: textLength * TEXT_BUDGET_FACTOR, remainingSpans: maxSpans };

  function isFull(): boolean {
    return budget.remainingText <= 0 || budget.remainingSpans <= 0;
  }

  function append({ range, type, priority }: Classified): void {
    if (isFull()) {
      return;
    }

    const length = Math.min(range.end.offset - range.start.offset, budget.remainingText);
    const bounded =
      length < range.end.offset - range.start.offset
        ? {
            ...range,
            end: textPosition(projection.lineStarts, range.start.offset + length),
          }
        : range;
    const ranges = codeRanges({
      source: projection.root,
      range: bounded,
      maxRanges: budget.remainingSpans,
    });
    budget.remainingText -= length;

    for (const physical of ranges) {
      if (physical.end.offset <= physical.start.offset) {
        continue;
      }

      spans.push({
        start: physical.start.offset,
        end: physical.end.offset,
        type,
        priority: projection.depth * EMBEDDING_PRIORITY_STRIDE + priority,
      });
      budget.remainingSpans -= 1;
    }
  }

  function result(): readonly Span[] {
    return [...spans];
  }

  return { append, isFull, result };
}
