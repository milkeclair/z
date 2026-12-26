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
