import { SpecialCharacters } from "../../character";
import { advance, type Cursor } from "../../cursor";
import type { ReadResult } from "./result";

export function readContinuation(cursor: Cursor): ReadResult<string> {
	return advance(cursor, SpecialCharacters.backslashLineFeed.length);
}
