import type { LoopStep } from "./loop";

export function again<State>(iteration: State): LoopStep<State, never> {
	return { kind: "continue", iteration };
}
