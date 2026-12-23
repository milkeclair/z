import { SpecialCharacters } from "../character";
import { scan } from "../scan";
import type { SourcePosition } from "../token";
import { current } from "./current";
import { eof } from "./eof";

export type Cursor = {
	readonly text: string;
	readonly position: SourcePosition;
};

type AdvanceResult = {
	readonly value: string;
	readonly cursor: Cursor;
};

type AdvanceState = {
	readonly cursor: Cursor;
	readonly remaining: number;
	readonly accumulatedText: string;
};

function advanceOne(cursor: Cursor, char: string): Cursor {
	const nextChar =
		cursor.text[cursor.position.offset + 1] ?? SpecialCharacters.empty;
	const newLine =
		char === SpecialCharacters.lineFeed ||
		(char === SpecialCharacters.carriageReturn &&
			nextChar !== SpecialCharacters.lineFeed);

	return {
		text: cursor.text,
		position: {
			offset: cursor.position.offset + 1,
			line: newLine ? cursor.position.line + 1 : cursor.position.line,
			character: newLine ? 0 : cursor.position.character + 1,
		},
	};
}

function advanceDone(scanState: AdvanceState): boolean {
	return scanState.remaining <= 0 || eof(scanState.cursor);
}

function advanceStep(scanState: AdvanceState): AdvanceState {
	const char = current(scanState.cursor);

	return {
		cursor: advanceOne(scanState.cursor, char),
		remaining: scanState.remaining - 1,
		accumulatedText: scanState.accumulatedText + char,
	};
}

export function advance(cursor: Cursor, length = 1): AdvanceResult {
	const result = scan({
		scanState: {
			cursor,
			remaining: length,
			accumulatedText: SpecialCharacters.empty,
		},
		done: advanceDone,
		step: advanceStep,
	});

	return {
		value: result.accumulatedText,
		cursor: result.cursor,
	};
}
