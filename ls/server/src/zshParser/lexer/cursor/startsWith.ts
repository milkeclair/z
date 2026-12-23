import type { Cursor } from "./index";

export function startsWith(cursor: Cursor, value: string): boolean {
	return cursor.text.startsWith(value, cursor.position.offset);
}
