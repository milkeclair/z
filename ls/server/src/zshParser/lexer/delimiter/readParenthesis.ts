import { again } from "../../../util/again";
import { close } from "./close";
import type { DelimiterStep, Frame, Progress } from "./index";
import { open } from "./open";
import { replace } from "./replace";

export function readParenthesis({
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
