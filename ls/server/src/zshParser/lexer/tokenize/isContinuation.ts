import { SpecialCharacters } from "../character";
import type { Cursor } from "../cursor";
import { startsWith } from "../cursor/startsWith";

export function isContinuation(cursor: Cursor): boolean {
	return startsWith(cursor, SpecialCharacters.backslashLineFeed);
}
