export type Stack<Value> = {
  readonly value: Value;
  readonly next: Stack<Value> | null;
};

export function pushStack<Value>(value: Value, next: Stack<Value> | null = null): Stack<Value> {
  return { value, next };
}

export function* stackValues<Value>(stack: Stack<Value> | null): Generator<Value> {
  const cursor = { current: stack };

  while (cursor.current) {
    yield cursor.current.value;
    cursor.current = cursor.current.next;
  }
}

/** 連結スタックを追加された順の配列にし、スタック自体は変更しない。 */
export function stackInsertionOrder<Value>(stack: Stack<Value> | null): Value[] {
  const values: Value[] = [];
  const cursor = { current: stack };

  while (cursor.current) {
    values.push(cursor.current.value);
    cursor.current = cursor.current.next;
  }

  return values.reverse();
}
