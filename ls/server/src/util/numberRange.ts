type RangeOptions = {
  readonly start: number;
  readonly end: number;
  readonly step?: number;
};

/** 終端を含めず、指定した間隔で数値を順に返す。 */
export function numberRange({
  start,
  end,
  step = 1,
}: RangeOptions): IteratorObject<number, undefined, unknown> {
  const position = { next: start };

  return Iterator.from({
    next(): IteratorResult<number, undefined> {
      const value = position.next;

      if (step > 0 ? value >= end : value <= end) {
        return { done: true, value: undefined };
      }

      position.next += step;

      return { done: false, value };
    },
  });
}
