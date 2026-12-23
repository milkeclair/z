import type { Progress } from "./index";

export function move(progress: Progress, index: number): Progress {
	return { ...progress, index };
}
