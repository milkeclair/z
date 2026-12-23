import type { LoopStep } from "./loop";

export function done<Result>(result: Result): LoopStep<never, Result> {
	return { kind: "done", result };
}
