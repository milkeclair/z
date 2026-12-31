import { again, done, loop } from '../util/loop';
import { lowerBound } from '../util/search';
import type { WordNode } from '../zshParser/ast';
import type { SourcePosition, SourceRange } from '../zshParser/source/location';
import { textLineStarts } from '../zshParser/source/textLineStarts';
import { textPosition } from '../zshParser/source/textPosition';
import type { DecodedLiteral, SourceSpan } from './literalTypes';

type Coordinates = {
  readonly origin: SourcePosition;
  readonly spans: readonly SourceSpan[];
  readonly lineStarts: readonly number[];
  readonly start: number;
  readonly end: number;
};

/** 入れ子の位置対応を元の単語内のオフセットへ平坦化し、変換関数の再帰的な連鎖を避ける。 */
function coordinates({
  word,
  literal,
  parent: outer,
}: {
  readonly word: Pick<WordNode, 'raw' | 'range'>;
  readonly literal: Pick<DecodedLiteral, 'spans' | 'end'>;
  readonly parent?: Pick<CodeSourceMap, 'coordinates'>;
}): Coordinates {
  const parent = outer?.coordinates;

  if (parent) {
    const spans = literal.spans.map((span) => {
      const start = word.range.start.offset + span.start;
      const end = word.range.start.offset + span.end;

      return {
        start: parent.spans[start]?.start ?? parent.end,
        end: parent.spans[end - 1]?.end ?? parent.end,
      };
    });
    const end = parent.spans[word.range.start.offset + literal.end]?.start ?? parent.end;

    return {
      origin: parent.origin,
      lineStarts: parent.lineStarts,
      spans,
      start: spans[0]?.start ?? end,
      end,
    };
  }

  const lineStarts = textLineStarts(word.raw);

  return {
    origin: word.range.start,
    lineStarts,
    spans: literal.spans,
    start: literal.spans[0]?.start ?? literal.end,
    end: literal.end,
  };
}

/** 元の記述内のオフセットを、物理的なUTF-16の位置へ変換する。 */
function sourcePosition(
  source: Pick<Coordinates, 'origin' | 'lineStarts'>,
  offset: number,
): SourcePosition {
  const local = textPosition(source.lineStarts, offset);

  return {
    offset: source.origin.offset + offset,
    line: source.origin.line + local.line,
    character: local.line === 0 ? source.origin.character + local.character : local.character,
  };
}

/** 長さ0のEOF診断も含め、復号後の範囲を元の記述位置へ変換する。 */
function codeRange(source: Coordinates, range: SourceRange): SourceRange {
  const start = source.spans[range.start.offset]?.start ?? source.end;
  const end =
    range.end.offset > range.start.offset
      ? (source.spans[range.end.offset - 1]?.end ?? source.end)
      : start;

  return { start: sourcePosition(source, start), end: sourcePosition(source, end) };
}

/** 元文書のカーソルを内側のUTF-16位置へ戻し、escapeの途中は編集対象から外す。 */
function codeOffset(source: Coordinates, offset: number): number | null {
  const relative = offset - source.origin.offset;

  if (relative < source.start || relative > source.end) {
    return null;
  }

  const low = lowerBound(source.spans.length, (index) => source.spans[index].end <= relative);
  const span = source.spans[low];

  if (span && span.start < relative && relative < span.end) {
    return null;
  }

  return low;
}

/** 引用の接続部分を含めず、元文書で連続する断片へ分割する。 */
function codeRanges({
  source,
  range,
  maxRanges = Number.POSITIVE_INFINITY,
}: {
  readonly source: Coordinates;
  readonly range: SourceRange;
  readonly maxRanges?: number;
}): readonly SourceRange[] {
  if (maxRanges <= 0) {
    return [];
  }

  const first = source.spans[range.start.offset];

  if (range.start.offset >= range.end.offset || !first) {
    return [];
  }

  // 変換元のspanを変更せず、連続している範囲だけを局所的に集約する。
  const active = { ...first };
  const ranges: SourceRange[] = [];
  function complete(): void {
    ranges.push({
      start: sourcePosition(source, active.start),
      end: sourcePosition(source, active.end),
    });
  }

  loop(range.start.offset + 1, (index) => {
    const span = source.spans[index];

    if (index >= range.end.offset || !span) {
      return done(null);
    }

    if (span.start <= active.end) {
      active.end = Math.max(active.end, span.end);

      return again(index + 1);
    }

    if (ranges.length + 1 >= maxRanges) {
      return done(null);
    }

    complete();
    active.start = span.start;
    active.end = span.end;

    return again(index + 1);
  });

  complete();

  return ranges;
}

export type CodeSourceMap = {
  readonly coordinates: Coordinates;
  readonly originalRange: (range: SourceRange) => SourceRange;
  readonly decodedOffset: (offset: number) => number | null;
  readonly originalSegments: (range: SourceRange, limit?: number) => readonly SourceRange[];
};

/** 変換方向ごとに同じ平坦な索引を参照し、親の対応表や構文木を保持しない。 */
export function flattenSourceMap(input: Parameters<typeof coordinates>[0]): CodeSourceMap {
  const source = coordinates(input);

  return {
    coordinates: source,
    originalRange: (range) => codeRange(source, range),
    decodedOffset: (offset) => codeOffset(source, offset),
    originalSegments: (range, limit) => codeRanges({ source, range, maxRanges: limit }),
  };
}
