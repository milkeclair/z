import { removeWordQuotes } from '../quote/wordQuotes';
import type { RegionReader } from './regionReader';

/** 終端語の静的な引用を外す。コマンド置換は展開せず原文のまま保持する。 */
export function decodeDelimiter({
  raw,
  shouldStripTabs,
  readRegion,
}: {
  readonly raw: string;
  readonly shouldStripTabs: boolean;
  readonly readRegion: RegionReader;
}): {
  readonly delimiter: string;
  readonly quoted: boolean;
} {
  const { value, quoted } = removeWordQuotes({
    raw,
    commandEnd: (start) => readRegion({ text: raw, start: start + 1, kind: 'paren' }),
    context: 'hereDocument',
  });

  return { delimiter: shouldStripTabs ? value.replace(/^\t+/, '') : value, quoted };
}
