import { SpecialCharacters } from "../../character";
import { advance, type Cursor } from "../../cursor";
import { current } from "../../cursor/current";
import { startsWith } from "../../cursor/startsWith";
import type { ReadResult } from "./result";

export function readNewline(cursor: Cursor): ReadResult<string> {
	if (startsWith(cursor, SpecialCharacters.crlf)) {
		return advance(cursor, SpecialCharacters.crlf.length);
	} else if (current(cursor) === SpecialCharacters.lineFeed) {
		return advance(cursor, SpecialCharacters.lineFeed.length);
	} else {
		return advance(cursor, SpecialCharacters.carriageReturn.length);
	}
}
