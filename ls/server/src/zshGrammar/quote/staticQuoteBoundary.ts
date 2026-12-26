export type StaticQuote = '' | "'" | '"' | 'ansi';

export type QuoteTransition<Quote> = {
  readonly quote: Quote;
  readonly width: number;
};

/** 静的なシェルリテラルに使われる開始・終了引用符を共通の字句規則で読む。 */
export function staticQuoteBoundary({
  raw,
  index,
  quote,
}: {
  readonly raw: string;
  readonly index: number;
  readonly quote: StaticQuote;
}): QuoteTransition<StaticQuote> | null {
  const char = raw[index];

  if (quote) {
    const closer = quote === 'ansi' ? "'" : quote;

    return char === closer ? { quote: '', width: 1 } : null;
  }

  if (char === '$' && raw[index + 1] === "'") {
    return { quote: 'ansi', width: 2 };
  }

  return char === "'" || char === '"' ? { quote: char, width: 1 } : null;
}
