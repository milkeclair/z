import type { Cursor } from "./index";

export function createCursor(text: string): Cursor {
	return {
		text,
		position: {
			offset: 0,
			line: 0,
			character: 0,
		},
	};
}
