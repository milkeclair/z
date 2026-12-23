import { pushStack } from "../../../util/stack";
import type { Frame, Progress } from "./index";

export function replace({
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
