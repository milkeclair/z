import type { Progress } from "./index";

export function close(progress: Progress, width: number): Progress {
	return {
		index: progress.index + width,
		frames: progress.frames?.next ?? null,
	};
}
