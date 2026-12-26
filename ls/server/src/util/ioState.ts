export type IoState<State> = {
  readonly read: () => State;
  readonly replace: (next: State) => void;
  readonly update: (transition: (previous: State) => State) => void;
};

/** I/O境界で、保持中の値への参照を更新する。 */
export function createIoState<State>(initial: State): IoState<State> {
  const reference = { current: initial };

  return {
    read: () => reference.current,
    replace: (next) => {
      reference.current = next;
    },
    update: (transition) => {
      reference.current = transition(reference.current);
    },
  };
}
