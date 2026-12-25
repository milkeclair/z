import { type QuoteTransition, type StaticQuote, staticQuoteBoundary } from './staticQuoteBoundary';

export type ShellQuote = StaticQuote | '`';

/** シェル単語の境界では、静的な引用に加えてバッククォートの範囲を扱う。 */
export function shellQuoteBoundary(input: {
  readonly raw: string;
  readonly index: number;
  readonly quote: ShellQuote;
}): QuoteTransition<ShellQuote> | null {
  const { raw, index, quote } = input;
  const char = raw[index];

  if (quote === '`') {
    return char === '`' ? { quote: '', width: 1 } : null;
  }

  return (
    staticQuoteBoundary({ raw, index, quote }) ??
    (quote === '' && char === '`' ? { quote: '`', width: 1 } : null)
  );
}
