import { again } from "../../../util/again";
import { close } from "./close";
import type { DelimiterStep, Frame, Progress } from "./index";
import { open } from "./open";

export function readExpression({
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
