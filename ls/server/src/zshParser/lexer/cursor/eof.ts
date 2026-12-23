import type { Cursor } from "./index";

export function eof(cursor: Cursor): boolean {
	return cursor.position.offset >= cursor.text.length;
}
