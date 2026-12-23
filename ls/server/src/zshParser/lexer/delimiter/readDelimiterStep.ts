import { again } from "../../../util/again";
import { done } from "../../../util/done";
import type {
	DelimiterMode,
	DelimiterStep,
	delimitedEnd,
	Progress,
} from "./index";
import { open } from "./open";
import { readExpression } from "./readExpression";
import { readHereDocument } from "./readHereDocument";
import { readNestedRegion } from "./readNestedRegion";
import { readParenthesis } from "./readParenthesis";
import { readQuoteBoundary } from "./readQuoteBoundary";
import { readShellSeparator } from "./readShellSeparator";
import { readShellWord } from "./readShellWord";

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

export function readDelimiterStep({
	scan,
	text,
	mode,
	progress,
}: {
	readonly text: string;
	readonly mode: DelimiterMode;
	readonly scan: typeof delimitedEnd;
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
		readHereDocument({ text, progress, frame, mode, scan }) ??
		readExpression({ text, progress, frame }) ??
		readParenthesis({ text, progress, frame }) ??
		readShellSeparator({ text, progress, frame }) ??
		readShellWord({ text, progress, frame })
	);
}
