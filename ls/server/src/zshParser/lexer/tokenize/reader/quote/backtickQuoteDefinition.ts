import type { QuoteDefinition } from "./definition";

export const BacktickQuoteDefinition: QuoteDefinition = {
	quoteKind: "backtick",
	start: "`",
	end: "`",
	escapeBackslash: true,
};
