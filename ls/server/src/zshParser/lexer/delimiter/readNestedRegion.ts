import { again } from "../../../util/again";
import { backtick } from "./backtick";
import { close } from "./close";
import type { DelimiterStep, Frame, Progress } from "./index";
import { move } from "./move";
import { open } from "./open";

export function readNestedRegion({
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

	if (startsSubstitution({ text, index, kind: frame.kind })) {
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

function startsSubstitution({
	text,
	index,
	kind,
}: {
	readonly text: string;
	readonly index: number;
	readonly kind: Frame["kind"];
}) {
	const char = text[index];
	const next = text[index + 1];

	return (
		next === "(" &&
		kind !== "arithmetic" &&
		kind !== "patternParen" &&
		(char === "<" ||
			char === ">" ||
			(char === "=" && (index === 0 || " =\t\r\n(".includes(text[index - 1]))))
	);
}
