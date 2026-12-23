import { SpecialCharacters } from "../../../character";

export type QuoteReadKind = "single" | "double" | "dollarSingle" | "backtick";

export type QuoteDefinition = {
	readonly quoteKind: QuoteReadKind;
	readonly start: string;
	readonly end: string;
	readonly escapeBackslash: boolean;
};

export const SingleQuoteDefinition: QuoteDefinition = {
	quoteKind: "single",
	start: SpecialCharacters.singleQuote,
	end: SpecialCharacters.singleQuote,
	escapeBackslash: false,
};
