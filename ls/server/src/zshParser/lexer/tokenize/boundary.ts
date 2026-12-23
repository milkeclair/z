import type { Cursor } from "../cursor";
import { current } from "../cursor/current";
import { findOperator } from "./findOperator";
import { isNewline } from "./isNewline";
import { isHorizontalWhitespace } from "./predicate";

export function isWordBoundary(cursor: Cursor): boolean {
	return (
		isHorizontalWhitespace(current(cursor)) ||
		isNewline(cursor) ||
		findOperator(cursor) !== null
	);
}
