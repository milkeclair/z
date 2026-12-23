import { SpecialCharacters } from "../../../character";
import type { QuoteDefinition } from "./definition";

export const DoubleQuoteDefinition: QuoteDefinition = {
	quoteKind: "double",
	start: SpecialCharacters.doubleQuote,
	end: SpecialCharacters.doubleQuote,
	escapeBackslash: true,
};
