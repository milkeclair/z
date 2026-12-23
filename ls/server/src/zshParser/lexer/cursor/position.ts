import type { SourcePosition } from "../token";
import type { Cursor } from "./index";

export function position(cursor: Cursor): SourcePosition {
	return cursor.position;
}
