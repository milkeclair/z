import type { OperatorKind } from "../token";

export type OperatorDefinition = {
	readonly value: string;
	readonly kind: OperatorKind;
};

export const SpecialCharacters = {
	empty: "",
	space: " ",
	tab: "\t",
	lineFeed: "\n",
	carriageReturn: "\r",
	crlf: "\r\n",
	backslash: "\\",
	backslashLineFeed: "\\\n",
	hash: "#",
	singleQuote: "'",
	doubleQuote: '"',
	ansiQuoteStart: "$'",
} as const;
