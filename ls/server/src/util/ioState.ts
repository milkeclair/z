export type IOState<State> = {
	readonly read: () => State;
	readonly replace: (next: State) => void;
	readonly update: (transition: (previous: State) => State) => void;
};

/** I/O境界で、保持中の値への参照を更新する。 */
export function createIOState<State>(snapshot: State): IOState<State> {
	return {
		read: () => snapshot,
		replace: (next) => {
			snapshot = next;
		},
		update: (transition) => {
			snapshot = transition(snapshot);
		},
	};
}
