import { lowerBound } from '../../util/search';
import type { SourcePosition, SourceRange } from './location';

export type TextRangeIndex = (startOffset: number, endOffset: number) => SourceRange;

/** 同じ原文から複数の範囲を取得する際、行頭を一度だけ求める。 */
export function createTextRangeIndex(start: SourcePosition, text: string): TextRangeIndex {
  const lineStarts = [
    0,
    ...Array.from(text.matchAll(/\r\n|\r|\n/g), (match) => match.index + match[0].length),
  ];

  function positionAt(offset: number): SourcePosition {
    const line = lowerBound(lineStarts.length, (index) => lineStarts[index] <= offset) - 1;

    // CRLFのCRまでの接頭辞も従来の範囲取得と同じ位置として扱う。
    if (text[offset - 1] === '\r' && text[offset] === '\n') {
      return { offset: start.offset + offset, line: start.line + line + 1, character: 0 };
    }

    return {
      offset: start.offset + offset,
      line: start.line + line,
      character: (line === 0 ? start.character : 0) + offset - lineStarts[line],
    };
  }

  return (startOffset, endOffset) => ({
    start: positionAt(startOffset),
    end: positionAt(endOffset),
  });
}
