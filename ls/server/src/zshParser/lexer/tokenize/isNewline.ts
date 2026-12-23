import { SpecialCharacters } from "../character";
import type { Cursor } from "../cursor";
import { current } from "../cursor/current";
import { startsWith } from "../cursor/startsWith";

export function isNewline(cursor: Cursor): boolean {
	return (
		startsWith(cursor, SpecialCharacters.crlf) ||
		current(cursor) === SpecialCharacters.lineFeed ||
		current(cursor) === SpecialCharacters.carriageReturn
	);
}
