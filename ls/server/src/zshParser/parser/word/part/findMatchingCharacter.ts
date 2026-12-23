import { delimitedEnd } from "../../../lexer/delimiter";
import { LeftBrace } from "./leftBrace";

export function findMatchingCharacter({
	text,
	index,
	max,
	open,
}: {
	readonly text: string;
	readonly index: number;
	readonly max: number;
	readonly open: string;
}): number | null {
	const kind = open === LeftBrace ? "brace" : "paren";
	const end = delimitedEnd({ text: text.slice(0, max), start: index, kind });

	return end === null ? null : end - 1;
}
