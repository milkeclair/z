import { pushStack } from "../../../util/stack";
import { frameOf } from "./frameOf";
import type { DelimiterKind, Progress } from "./index";

export function open({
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
