import { again } from "../../../util/again";
import type { DelimiterStep, Frame, Progress } from "./index";
import { move } from "./move";
import { replace } from "./replace";

export function readShellSeparator({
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
