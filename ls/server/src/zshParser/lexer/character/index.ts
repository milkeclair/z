import type { OperatorKind } from "../token";

export type OperatorDefinition = {
	readonly value: string;
	readonly kind: OperatorKind;
};

type SpecialCharacterSet = {
	readonly empty: string;
	readonly space: string;
	readonly tab: string;
	readonly lineFeed: string;
	readonly carriageReturn: string;
	readonly crlf: string;
	readonly backslash: string;
	readonly backslashLineFeed: string;
	readonly hash: string;
	readonly singleQuote: string;
	readonly doubleQuote: string;
	readonly ansiQuoteStart: string;
};

export const SpecialCharacters: SpecialCharacterSet = {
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
};
