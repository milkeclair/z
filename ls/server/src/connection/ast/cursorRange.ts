import type { SourceRange } from '../../zshParser/source/location';

/** 編集中のカーソルは範囲の終端も選択できる。 */
export function containsCursor(range: SourceRange, offset: number): boolean {
  return range.start.offset <= offset && offset <= range.end.offset;
}
