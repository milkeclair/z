import { decodeDelimiter } from './delimiters/decodeDelimiter';
import { readHeader } from './delimiters/header';
import { scanRegion } from './delimiters/progress';
import type { RegionReader } from './delimiters/regionReader';
import type { HereDocDelimiter } from './hereDocument/contracts';
import { removeWordQuotes } from './quote/wordQuotes';

export type { DelimiterKind } from './delimiters/progress';

/** ヒアドキュメント終端語に含まれる構文は、新しいヒアドキュメントを開始しない。 */
const headerRegion: RegionReader = ({ text, start, kind }) => {
  return scanRegion({ text }, { start, kind });
};

/** 対応する区切りまで字句領域を読み、終端の直後の位置を返す。EOFならnullを返す。 */
export function delimitedEnd({ text, start, kind }: Parameters<RegionReader>[0]): number | null {
  return scanRegion({ text, readHeader: (offset) => hereDocHeader(text, offset) }, { start, kind });
}

export function hereDocDelimiter(
  raw: string,
  shouldStripTabs = false,
): { readonly delimiter: string; readonly quoted: boolean } {
  return decodeDelimiter({ raw, shouldStripTabs, readRegion: headerRegion });
}

export function hereDocHeader(
  text: string,
  start: number,
): (HereDocDelimiter & { readonly end: number }) | null {
  return readHeader({ text, readRegion: headerRegion }, start);
}

/** 静的な単語の引用だけを外し、展開そのものは評価しない。 */
export function unquoteWord(raw: string): string {
  return removeWordQuotes({
    raw,
    commandEnd: (start) => headerRegion({ text: raw, start: start + 1, kind: 'paren' }),
    context: 'word',
  }).value;
}
