export type LoopStep<State, Result> =
	| { readonly kind: "continue"; readonly iteration: State }
	| { readonly kind: "done"; readonly result: Result };

/** 各反復が返す次の値を、呼び出しスタックを増やさず処理する。 */
export function loop<State, Result>(
	initial: State,
	step: (iteration: Readonly<State>) => LoopStep<State, Result>,
): Result {
	const cursor: { current: LoopStep<State, Result> } = {
		current: again(initial),
	};
	while (cursor.current.kind === "continue") {
		cursor.current = step(cursor.current.iteration);
	}

	return cursor.current.result;
}

export function again<State>(iteration: State): LoopStep<State, never> {
	return { kind: "continue", iteration };
}

export function done<Result>(result: Result): LoopStep<never, Result> {
	return { kind: "done", result };
}
