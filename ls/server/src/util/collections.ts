import { type Draft, enableMapSet, Immer } from 'immer';

enableMapSet();

// ASTやSDKから借りた値には凍結を適用せず、公開する型で読み取り専用にする。
const immer = new Immer({ autoFreeze: false });

export function produce<State>(state: State, update: (draft: Draft<State>) => void): State {
  return immer.produce(state, update);
}

export function numberRange(
  start: number,
  end: number,
  step = 1,
): IteratorObject<number, undefined, unknown> {
  return Iterator.from({
    next(): IteratorResult<number, undefined> {
      if (step > 0 ? start >= end : start <= end) {
        return { done: true, value: undefined };
      }

      const value = start;
      start += step;

      return { done: false, value };
    },
  });
}

function* prefix<Value>(
  values: Iterable<Value>,
  keep: (value: Value) => boolean,
): Generator<Value> {
  for (const value of values) {
    if (!keep(value)) {
      return;
    }
    yield value;
  }
}

export function takeWhile<Value>(values: Iterable<Value>, keep: (value: Value) => boolean) {
  return Iterator.from(prefix(values, keep));
}
