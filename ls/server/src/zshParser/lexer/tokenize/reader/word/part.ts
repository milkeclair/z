import type { Cursor } from "../../../cursor";
import { eof } from "../../../cursor/eof";
import type { WordState } from "./state";

export function readWordDone({
	isWordBoundary,
	scanState,
}: {
	readonly isWordBoundary: (cursor: Cursor) => boolean;
	readonly scanState: Pick<WordState, "cursor">;
}): boolean {
	return eof(scanState.cursor) || isWordBoundary(scanState.cursor);
}
