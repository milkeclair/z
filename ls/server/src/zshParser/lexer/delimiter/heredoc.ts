import { again } from "../../../util/again";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";

export type Escape = {
	readonly value: string;
	readonly end: number;
	readonly byte: boolean;
	readonly valid: boolean;
};

export type EscapePrefix = {
	readonly index: number;
	readonly mask: number;
	readonly control: boolean;
	readonly escapedCharacter: boolean;
};

export type DelimiterProgress = {
	readonly index: number;
	readonly quote: string;
	readonly delimiter: string;
	readonly quoted: boolean;
	readonly bytes: ReadonlyArray<number>;
};

type HereDocRequest = {
	readonly delimiter: string;
	readonly quoted: boolean;
	readonly stripTabs: boolean;
};

type LogicalLine = {
	readonly index: number;
	readonly line: string;
	readonly physicalStart: boolean;
};

function logicalLine({
	text,
	start,
	request,
}: {
	readonly text: string;
	readonly start: number;
	readonly request: HereDocRequest;
}): LogicalLine {
	return loop<LogicalLine, LogicalLine>(
		{ index: start, line: "", physicalStart: true },
		(scanState) => {
			const { index, line } = scanState;

			if (index >= text.length) {
				return done(scanState);
			}

			const char = text[index];

			if (scanState.physicalStart && request.stripTabs && char === "\t") {
				return again({ ...scanState, index: index + 1 });
			}

			const current = { ...scanState, physicalStart: false };

			if (!request.quoted && char === "\\") {
				const continuation = continueLine(text, current);

				if (continuation) {
					return again(continuation);
				}
			}

			return char === "\r" || char === "\n"
				? done(current)
				: again({ ...current, index: index + 1, line: line + char });
		},
	);
}

/** ソース全文を保ちながら、論理的な終端行に対応する物理的な範囲を見つける。 */
export function hereDocEnd({
	text,
	start,
	request,
}: {
	readonly text: string;
	readonly start: number;
	readonly request: HereDocRequest;
}): {
	readonly start: number;
	readonly end: number;
} | null {
	return loop<
		number,
		{
			readonly start: number;
			readonly end: number;
		} | null
	>(start, (index) => {
		if (index >= text.length) {
			return done(null);
		}

		const line = logicalLine({ text, start: index, request });
		const next =
			text[line.index] === "\r" && text[line.index + 1] === "\n"
				? line.index + 2
				: Math.min(line.index + 1, text.length);

		return line.line === request.delimiter
			? done({ start: index, end: next })
			: again(next);
	});
}

function continueLine(text: string, current: LogicalLine): LogicalLine | null {
	const { index, line } = current;
	const next = text[index + 1];

	if (next === "\n") {
		return { ...current, index: index + 2 };
	}

	if (next === "\r" && text[index + 2] === "\n") {
		return { ...current, index: index + "\\\r\n".length };
	}

	return next === "\\"
		? { ...current, index: index + 2, line: line + "\\\\" }
		: null;
}
