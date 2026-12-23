import { advance, type Cursor } from "../../../cursor";
import { current } from "../../../cursor/current";
import { startsWith } from "../../../cursor/startsWith";
import { delimitedEnd } from "../../../delimiter";
import type { ReadResult } from "../result";
import { AnsiQuoteDefinition } from "./ansiQuoteDefinition";
import { BacktickQuoteDefinition } from "./backtickQuoteDefinition";
import {
	type QuoteDefinition,
	type QuoteReadKind,
	SingleQuoteDefinition,
} from "./definition";
import { DoubleQuoteDefinition } from "./doubleQuoteDefinition";

type QuotedValue = {
	readonly text: string;
	readonly closed: boolean;
};

type QuoteReadValue = QuotedValue & {
	readonly quoteKind: QuoteReadKind;
};

function readQuoted(
	cursor: Cursor,
	definition: Pick<QuoteDefinition, "quoteKind">,
): ReadResult<QuoteReadValue> {
	const end = delimitedEnd({
		text: cursor.text,
		start: cursor.position.offset,
		kind: definition.quoteKind,
	});
	const result = advance(
		cursor,
		(end ?? cursor.text.length) - cursor.position.offset,
	);

	return {
		value: {
			text: result.value,
			closed: end !== null,
			quoteKind: definition.quoteKind,
		},
		cursor: result.cursor,
	};
}

export function readQuote(cursor: Cursor): ReadResult<QuoteReadValue> | null {
	if (current(cursor) === BacktickQuoteDefinition.start) {
		return readQuoted(cursor, BacktickQuoteDefinition);
	} else if (startsWith(cursor, AnsiQuoteDefinition.start)) {
		return readQuoted(cursor, AnsiQuoteDefinition);
	} else if (current(cursor) === SingleQuoteDefinition.start) {
		return readQuoted(cursor, SingleQuoteDefinition);
	} else if (current(cursor) === DoubleQuoteDefinition.start) {
		return readQuoted(cursor, DoubleQuoteDefinition);
	} else {
		return null;
	}
}
