export type LoopStep<State, Result> =
  | { readonly kind: 'continue'; readonly next: State }
  | { readonly kind: 'done'; readonly result: Result };

/** 各反復が返す次の値を、呼び出しスタックを増やさず処理する。 */
export function loop<State, Result>(
  initial: State,
  step: (current: Readonly<State>) => LoopStep<State, Result>,
): Result {
  const progress: { current: LoopStep<State, Result> } = { current: again(initial) };

  while (progress.current.kind === 'continue') {
    progress.current = step(progress.current.next);
  }

  return progress.current.result;
}

export function again<State>(next: State): LoopStep<State, never> {
  return { kind: 'continue', next };
}

export function done<Result>(result: Result): LoopStep<never, Result> {
  return { kind: 'done', result };
}
