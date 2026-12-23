import { again } from "../../../util/again";
import { backtick } from "./backtick";
import { close } from "./close";
import type { DelimiterStep, Frame, Progress } from "./index";
import { move } from "./move";

export function readQuoteBoundary({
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
