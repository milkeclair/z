import { again, done, loop } from '../../util/loop';
import type { Span } from './types';

type BoundaryEvent = {
  readonly offset: number;
  readonly start: boolean;
  readonly span: Span;
  readonly id: number;
};

type ActiveSpans = ReadonlyMap<number, Span>;

function boundaryEvents(spans: readonly Span[]): readonly BoundaryEvent[] {
  return spans
    .flatMap((span, id) => [
      { offset: span.start, start: true, span, id },
      { offset: span.end, start: false, span, id },
    ])
    .toSorted((left, right) => left.offset - right.offset);
}

function visibleSpan(active: ActiveSpans): Span | undefined {
  return Iterator.from(active.values()).reduce<Span | undefined>(
    (selected, span) => (!selected || span.priority > selected.priority ? span : selected),
    undefined,
  );
}

function appendSpan(
  spans: Span[],
  {
    selected,
    start,
    end,
  }: { readonly selected: Span | undefined; readonly start: number; readonly end: number },
): void {
  if (!selected || end <= start) {
    return;
  }

  const last = spans.at(-1);

  if (last && last.end === start && last.type === selected.type) {
    spans[spans.length - 1] = { ...last, end };

    return;
  }

  spans.push({ ...selected, start, end });
}

function applyBoundaryEvents(
  events: readonly BoundaryEvent[],
  { index: startIndex, active }: { readonly index: number; readonly active: Map<number, Span> },
): number {
  const offset = events[startIndex].offset;

  return loop(startIndex, (index) => {
    const event = events[index];

    if (event?.offset !== offset) {
      return done(index);
    }

    if (event.start) {
      active.set(event.id, event.span);
    } else {
      active.delete(event.id);
    }

    return again(index + 1);
  });
}

/** 外側の文字列より深いコードを優先し、重複しない範囲へ整列する。 */
export function disjoint(spans: readonly Span[]): readonly Span[] {
  const events = boundaryEvents(spans);

  const active = new Map<number, Span>();
  const ordered: Span[] = [];
  const cursor = { offset: 0, index: 0 };

  while (cursor.index < events.length) {
    const event = events[cursor.index];

    appendSpan(ordered, { selected: visibleSpan(active), start: cursor.offset, end: event.offset });
    cursor.index = applyBoundaryEvents(events, { index: cursor.index, active });
    cursor.offset = event.offset;
  }

  return ordered;
}
