import { lineBreaks } from './lineBreaks';

/** CRLFを一つの改行として扱い、UTF-16位置の逆引き用に行頭を保存する。 */
export function textLineStarts(text: string): readonly number[] {
  return [0, ...lineBreaks(text)];
}
