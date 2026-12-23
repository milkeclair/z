import { type LoopStep, loop } from "../../../util/loop";
import { pushStack, type Stack } from "../../../util/stack";
import { frameOf } from "./frameOf";
import { readDelimiterStep } from "./readDelimiterStep";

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

export type CasePhase = "header" | "pattern" | "body";

export type HereDoc = {
	readonly delimiter: string;
	readonly quoted: boolean;
	readonly stripTabs: boolean;
};

export type Frame = {
	readonly kind: DelimiterKind;
	readonly cases: readonly CasePhase[];
	readonly commandStart: boolean;
	readonly hereDocs?: readonly HereDoc[];
};

export type Progress = {
	readonly index: number;
	readonly frames: Stack<Frame> | null;
};

export type DelimiterMode = "shell" | "hereDocWord";

export type DelimiterStep = LoopStep<Progress, number | null>;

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
		(progress) =>
			readDelimiterStep({ text, mode, progress, scan: delimitedEnd }),
	);
}
