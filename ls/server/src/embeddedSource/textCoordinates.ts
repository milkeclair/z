import { lowerBound } from '../util/search';
import { lineBreaks } from '../zshParser/source/lineBreaks';
import type { SourcePosition } from '../zshParser/source/location';

/** CRLFを一つの改行として扱い、UTF-16位置の逆引き用に行頭を保存する。 */
export function textLineStarts(text: string): readonly number[] {
  return [0, ...lineBreaks(text)];
}

/** キャッシュした行頭から、復号済みコードの位置を返す。 */
export function textPosition(starts: readonly number[], offset: number): SourcePosition {
  const line = Math.max(0, lowerBound(starts.length, (index) => starts[index] <= offset) - 1);

  return { offset, line, character: offset - starts[line] };
}
