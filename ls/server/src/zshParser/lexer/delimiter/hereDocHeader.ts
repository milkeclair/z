import { again } from "../../../util/again";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import { doubleEscape } from "./doubleEscape";
import type { delimitedEnd } from "./index";
import { unquoteDelimiter } from "./unquoteDelimiter";

function skipHeaderWhitespace(text: string, start: number): number {
	return loop(start, (index) => {
		if (index >= text.length) {
			return done(index);
		}

		if (text[index] === " " || text[index] === "\t") {
			return again(index + 1);
		}

		if (text[index] === "\\" && text[index + 1] === "\n") {
			return again(index + 2);
		}

		if (
			text[index] === "\\" &&
			text[index + 1] === "\r" &&
			text[index + 2] === "\n"
		) {
			return again(index + "\\\r\n".length);
		}

		return done(index);
	});
}

type HeaderCursor = { readonly index: number; readonly quote: string };

function headerWordEnd(input: HeaderInput): number | null {
	return loop<HeaderCursor, number | null>(
		{ index: input.start, quote: "" },
		(cursor) => readHeaderWord(input, cursor),
	);
}

function readHeaderWord({ text, scan }: HeaderInput, scanState: HeaderCursor) {
	const { index, quote } = scanState;

	if (index >= text.length) {
		return done(quote ? null : index);
	}

	const char = text[index];

	if (startsExpansion(text, scanState)) {
		const end = scan({
			text,
			start: index + 1,
			kind: text[index + 1] === "(" ? "paren" : "brace",
			mode: "hereDocWord",
		});

		return end === null ? done(null) : again({ ...scanState, index: end });
	}

	if (char === "\\" && quote !== "'") {
		const width = escapeWidth(quote, text[index + 1] ?? "");

		return again({ ...scanState, index: index + width });
	}

	if (!quote && char === "$" && text[index + 1] === "'") {
		return again({ quote: "ansi", index: index + 2 });
	}

	return headerCharacter(scanState, char);
}

function escapeWidth(quote: string, next: string) {
	return quote === "ansi" || !quote || doubleEscape(next) ? 2 : 1;
}

type HeaderInput = {
	readonly text: string;
	readonly start: number;
	readonly scan: typeof delimitedEnd;
};

/** 内容をシェル構文として扱わず、引用された終端名を読む。 */
export function hereDocHeader({ text, start, scan }: HeaderInput): {
	readonly delimiter: string;
	readonly quoted: boolean;
	readonly stripTabs: boolean;
	readonly end: number;
} | null {
	const stripTabs = text[start + 2] === "-";
	const first = skipHeaderWhitespace(
		text,
		start + (stripTabs ? "<<-".length : "<<".length),
	);

	if (text[first] === "#") {
		return null;
	}

	const end = headerWordEnd({ text, start: first, scan });

	if (end === null || end === first) {
		return null;
	}

	const raw = text.slice(first, end);

	return {
		...unquoteDelimiter({
			raw,
			stripTabs,
			commandEnd: (offset) =>
				scan({
					text: raw,
					start: offset + 1,
					kind: "paren",
					mode: "hereDocWord",
				}),
		}),
		stripTabs,
		end,
	};
}

function headerCharacter(scanState: HeaderCursor, char: string) {
	const { quote, index } = scanState;

	if (quote) {
		return again({
			index: index + 1,
			quote: char === (quote === "ansi" ? "'" : quote) ? "" : quote,
		});
	}

	if (char === "'" || char === '"' || char === "`") {
		return again({ quote: char, index: index + 1 });
	}

	return " \t\r\n;|&()<>".includes(char)
		? done(index)
		: again({ ...scanState, index: index + 1 });
}

function startsExpansion(text: string, { quote, index }: HeaderCursor) {
	if (quote === "'" || quote === "ansi") {
		return false;
	}

	const next = text[index + 1];

	return text[index] === "$" && (next === "(" || next === "{");
}
