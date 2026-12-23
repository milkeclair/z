import { SpecialCharacters } from "../../../character";
import type { QuoteDefinition } from "./definition";

export const AnsiQuoteDefinition: QuoteDefinition = {
	quoteKind: "dollarSingle",
	start: SpecialCharacters.ansiQuoteStart,
	end: SpecialCharacters.singleQuote,
	escapeBackslash: true,
};
