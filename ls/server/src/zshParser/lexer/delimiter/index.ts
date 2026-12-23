import { again } from "../../../util/again";
import { done } from "../../../util/done";
import { type LoopStep, loop } from "../../../util/loop";
import { numberRange } from "../../../util/numberRange";
import { pushStack, type Stack } from "../../../util/stack";
import { hereDocHeader } from "./hereDocHeader";
import { hereDocEnd } from "./heredoc";

export type DelimiterKind =
	| "single"
	| "dollarSingle"
	| "double"
	| "backtick"
	| "paren"
	| "arrayParen"
	| "patternParen"
	| "brace"
	| "arithmetic"
	| "condition";

type CasePhase = "header" | "pattern" | "body";

type HereDoc = {
	readonly delimiter: string;
	readonly quoted: boolean;
	readonly stripTabs: boolean;
};

type Frame = {
	readonly kind: DelimiterKind;
	readonly cases: readonly CasePhase[];
	readonly commandStart: boolean;
	readonly hereDocs?: readonly HereDoc[];
};

type Progress = {
	readonly index: number;
	readonly frames: Stack<Frame> | null;
};

type DelimiterMode = "shell" | "hereDocWord";

type DelimiterStep = LoopStep<Progress, number | null>;

const backtick = "`";

function frameOf(kind: DelimiterKind): Frame {
	return { kind, cases: [], commandStart: true };
}

function move(progress: Progress, index: number): Progress {
	return { ...progress, index };
}

function open({
	progress,
	kind,
	width,
}: {
	readonly progress: Progress;
	readonly kind: DelimiterKind;
	readonly width: number;
}): Progress {
	return {
		index: progress.index + width,
		frames: pushStack(frameOf(kind), progress.frames),
	};
}

function close(progress: Progress, width: number): Progress {
	return {
		index: progress.index + width,
		frames: progress.frames?.next ?? null,
	};
}

function replace({
	progress,
	frame,
	index,
}: {
	readonly progress: Progress;
	readonly frame: Frame;
	readonly index: number;
}): Progress {
	return { index, frames: pushStack(frame, progress.frames?.next ?? null) };
}

function pendingHeredocEnd({
	text,
	start,
	requests,
}: {
	readonly text: string;
	readonly start: number;
	readonly requests: readonly HereDoc[];
}): number | null {
	return loop<
		{
			readonly index: number;
			readonly offset: number;
		},
		number | null
	>({ index: 0, offset: start }, (scanState) => {
		const request = requests[scanState.index];

		if (!request) {
			return done(scanState.offset);
		}

		const ending = hereDocEnd({ text, start: scanState.offset, request });

		return ending
			? again({ index: scanState.index + 1, offset: ending.end })
			: done(null);
	});
}

function nextCases(frame: Frame, word: string): readonly CasePhase[] {
	const phase = frame.cases.at(-1);

	if (
		(frame.kind === "paren" || frame.kind === "backtick") &&
		word === "case" &&
		frame.commandStart
	) {
		return [...frame.cases, "header"];
	}

	if (word === "in" && phase === "header") {
		return [...frame.cases.slice(0, -1), "pattern"];
	}

	if (
		word === "esac" &&
		frame.cases.length > 0 &&
		(frame.commandStart || phase === "pattern")
	) {
		return frame.cases.slice(0, -1);
	}

	return frame.cases;
}

function readQuoteBoundary({
	text,
	progress,
	frame,
}: {
	readonly text: string;
	readonly progress: Progress;
	readonly frame: Pick<Frame, "kind">;
}): DelimiterStep | null {
	const { index } = progress;
	const char = text[index];

	if (frame.kind === "single" || frame.kind === "dollarSingle") {
		if (char === "\\" && frame.kind === "dollarSingle") {
			return again(move(progress, index + 2));
		}

		return again(char === "'" ? close(progress, 1) : move(progress, index + 1));
	}

	if (char === "\\") {
		return again(move(progress, index + 2));
	}

	if (
		(frame.kind === "double" && char === '"') ||
		(frame.kind === "backtick" && char === backtick)
	) {
		return again(close(progress, 1));
	}

	return null;
}

function readSubstitutionStart(
	text: string,
	progress: Progress,
): DelimiterStep | null {
	const { index } = progress;
	const char = text[index];
	const next = text[index + 1];

	if (char === "$" && next === "(") {
		return again(
			text[index + 2] === "("
				? open({ progress, kind: "arithmetic", width: 3 })
				: open({ progress, kind: "paren", width: 2 }),
		);
	}

	if (char === "$" && next === "{") {
		return again(open({ progress, kind: "brace", width: 2 }));
	}

	return null;
}

function readNestedRegion({
	text,
	progress,
	frame,
}: {
	readonly text: string;
	readonly progress: Progress;
	readonly frame: Pick<Frame, "kind">;
}): DelimiterStep | null {
	const { index } = progress;
	const char = text[index];
	const next = text[index + 1];

	if (frame.kind === "double") {
		return again(
			char === backtick
				? open({ progress, kind: "backtick", width: 1 })
				: move(progress, index + 1),
		);
	}

	if (
		next === "(" &&
		frame.kind !== "arithmetic" &&
		frame.kind !== "patternParen" &&
		(char === "<" ||
			char === ">" ||
			(char === "=" && (index === 0 || " =\t\r\n(".includes(text[index - 1]))))
	) {
		return again(open({ progress, kind: "paren", width: 2 }));
	}

	if (char === "$" && next === "'") {
		return again(open({ progress, kind: "dollarSingle", width: 2 }));
	}

	if (char === "'") {
		return again(open({ progress, kind: "single", width: 1 }));
	}

	if (char === '"') {
		return again(open({ progress, kind: "double", width: 1 }));
	}

	if (char === backtick) {
		return again(open({ progress, kind: "backtick", width: 1 }));
	}

	if (frame.kind === "brace") {
		if (char === "{") {
			return again(open({ progress, kind: "brace", width: 1 }));
		}

		return again(char === "}" ? close(progress, 1) : move(progress, index + 1));
	}

	return null;
}

function readHereDocument({
	text,
	progress,
	frame,
	mode,
}: {
	readonly text: string;
	readonly progress: Progress;
	readonly frame: Frame;
	readonly mode: DelimiterMode;
}): DelimiterStep | null {
	const { index } = progress;
	const char = text[index];

	if (
		mode === "shell" &&
		(frame.kind === "paren" || frame.kind === "backtick") &&
		text.startsWith("<<", index) &&
		!text.startsWith("<<<", index)
	) {
		const header = hereDocHeader({ text, start: index, scan: delimitedEnd });

		if (header) {
			const request = {
				delimiter: header.delimiter,
				quoted: header.quoted,
				stripTabs: header.stripTabs,
			};

			return again(
				replace({
					progress,
					frame: { ...frame, hereDocs: [...(frame.hereDocs ?? []), request] },
					index: header.end,
				}),
			);
		}
	}

	if (char === "\n" && frame.hereDocs?.length) {
		const ending = pendingHeredocEnd({
			text,
			start: index + 1,
			requests: frame.hereDocs,
		});

		return ending === null
			? done(null)
			: again(
					replace({
						progress,
						frame: { ...frame, hereDocs: [], commandStart: true },
						index: ending,
					}),
				);
	}

	return null;
}

function readExpression({
	text,
	progress,
	frame,
}: {
	readonly text: string;
	readonly progress: Progress;
	readonly frame: Pick<Frame, "kind">;
}): DelimiterStep | null {
	const { index } = progress;

	if (frame.kind === "condition" && text.startsWith("]]", index)) {
		return again(close(progress, 2));
	}

	if (frame.kind === "arithmetic" && text.startsWith("))", index)) {
		return again(close(progress, 2));
	}

	if (frame.kind !== "condition" && text.startsWith("[[", index)) {
		return again(open({ progress, kind: "condition", width: 2 }));
	}

	if (
		text.startsWith("((", index) &&
		frame.kind !== "arithmetic" &&
		frame.kind !== "patternParen" &&
		frame.kind !== "arrayParen"
	) {
		return again(open({ progress, kind: "arithmetic", width: 2 }));
	}

	return null;
}

function readParenthesis({
	text,
	progress,
	frame,
}: {
	readonly text: string;
	readonly progress: Progress;
	readonly frame: Frame;
}): DelimiterStep | null {
	const { index } = progress;
	const char = text[index];

	const phase = frame.cases.at(-1);

	if (char === "(" && phase !== "pattern") {
		const nested =
			frame.kind === "condition" ||
			frame.kind === "arithmetic" ||
			frame.kind === "arrayParen" ||
			frame.kind === "patternParen"
				? "patternParen"
				: "paren";

		return again(open({ progress, kind: nested, width: 1 }));
	}

	if (char === ")") {
		return again(
			phase === "pattern"
				? replace({
						progress,
						frame: {
							...frame,
							cases: [...frame.cases.slice(0, -1), "body"],
							commandStart: true,
						},
						index: index + 1,
					})
				: close(progress, 1),
		);
	}

	return null;
}

function readShellSeparator({
	text,
	progress,
	frame,
}: {
	readonly text: string;
	readonly progress: Progress;
	readonly frame: Frame;
}): DelimiterStep | null {
	const { index } = progress;
	const char = text[index];

	const phase = frame.cases.at(-1);

	if (
		char === "#" &&
		(frame.kind === "paren" ||
			frame.kind === "backtick" ||
			frame.kind === "arrayParen") &&
		(index === 0 || " \t\r\n;|&(".includes(text[index - 1]))
	) {
		const newline = text.indexOf("\n", index);

		return again(move(progress, newline < 0 ? text.length : newline));
	}

	if (
		phase === "body" &&
		(text.startsWith(";;", index) ||
			text.startsWith(";&", index) ||
			text.startsWith(";|", index))
	) {
		return again(
			replace({
				progress,
				frame: {
					...frame,
					cases: [...frame.cases.slice(0, -1), "pattern"],
					commandStart: true,
				},
				index: index + 2,
			}),
		);
	}

	if (";\n|&".includes(char)) {
		return again(
			replace({
				progress,
				frame: { ...frame, commandStart: true },
				index: index + 1,
			}),
		);
	}

	if (" \t\r".includes(char)) {
		return again(move(progress, index + 1));
	}

	return null;
}

function readShellWord({
	text,
	progress,
	frame,
}: {
	readonly text: string;
	readonly progress: Progress;
	readonly frame: Frame;
}): DelimiterStep {
	const { index } = progress;

	const end =
		numberRange({ start: index, end: text.length }).find(
			(offset) =>
				" \t\r\n;|&(){}\\\"'$".includes(text[offset]) ||
				text[offset] === backtick,
		) ?? text.length;

	if (end === index) {
		return again(move(progress, index + 1));
	}

	const word = text.slice(index, end);

	return again(
		replace({
			progress,
			frame: {
				...frame,
				cases: nextCases(frame, word),
				commandStart: [
					"if",
					"while",
					"until",
					"then",
					"do",
					"else",
					"elif",
					"!",
				].includes(word),
			},
			index: end,
		}),
	);
}

function readDelimiterStep({
	text,
	mode,
	progress,
}: {
	readonly text: string;
	readonly mode: DelimiterMode;
	readonly progress: Progress;
}): DelimiterStep {
	const frame = progress.frames?.value;

	if (!frame) {
		return done(Math.min(progress.index, text.length));
	}

	if (progress.index >= text.length) {
		return done(null);
	}

	return (
		readQuoteBoundary({ text, progress, frame }) ??
		readSubstitutionStart(text, progress) ??
		readNestedRegion({ text, progress, frame }) ??
		readHereDocument({ text, progress, frame, mode }) ??
		readExpression({ text, progress, frame }) ??
		readParenthesis({ text, progress, frame }) ??
		readShellSeparator({ text, progress, frame }) ??
		readShellWord({ text, progress, frame })
	);
}

/** 対応する区切りまで字句領域を読み、終端の直後の位置を返す。EOFならnullを返す。 */
export function delimitedEnd({
	text,
	start,
	kind,
	mode = "shell",
}: {
	readonly text: string;
	readonly start: number;
	readonly kind: DelimiterKind;
	readonly mode?: DelimiterMode;
}): number | null {
	const width =
		kind === "arithmetic" || kind === "condition" || kind === "dollarSingle"
			? 2
			: 1;

	return loop<Progress, number | null>(
		{ index: start + width, frames: pushStack(frameOf(kind)) },
		(progress) => readDelimiterStep({ text, mode, progress }),
	);
}
