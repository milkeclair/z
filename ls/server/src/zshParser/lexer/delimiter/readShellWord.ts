import { again } from "../../../util/again";
import { numberRange } from "../../../util/numberRange";
import { backtick } from "./backtick";
import type { CasePhase, DelimiterStep, Frame, Progress } from "./index";
import { move } from "./move";
import { replace } from "./replace";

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

export function readShellWord({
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
