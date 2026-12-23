import { SpecialCharacters } from "../character";
import type { Cursor } from "./index";

export function current(cursor: Cursor): string {
	return cursor.text[cursor.position.offset] ?? SpecialCharacters.empty;
}
