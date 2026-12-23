import { SpecialCharacters } from "../../character";
import { advance, type Cursor } from "../../cursor";
import { eof } from "../../cursor/eof";
import { scan } from "../../scan";
import type { ReadResult } from "./result";

type TextReadState = {
	readonly accumulatedText: string;
	readonly cursor: Cursor;
};

export function readTextWhile({
	cursor,
	shouldContinue,
}: {
	readonly cursor: Cursor;
	readonly shouldContinue: (cursor: Cursor) => boolean;
}): ReadResult<string> {
	const result = scan({
		scanState: {
			accumulatedText: SpecialCharacters.empty,
			cursor,
		},
		done: (scanState: TextReadState) =>
			eof(scanState.cursor) || !shouldContinue(scanState.cursor),
		step: (scanState: TextReadState): TextReadState => {
			const result = advance(scanState.cursor);

			return {
				accumulatedText: scanState.accumulatedText + result.value,
				cursor: result.cursor,
			};
		},
	});

	return { value: result.accumulatedText, cursor: result.cursor };
}
