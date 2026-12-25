import { advancePosition } from '../../source/advancePosition';
import { type SourcePosition, ZeroPosition } from '../../source/location';
import { SpecialCharacters } from '../character';
import { scan } from '../scan';

export type Cursor = {
  readonly text: string;
  readonly position: SourcePosition;
};

type AdvanceResult = {
  readonly value: string;
  readonly cursor: Cursor;
};

type AdvanceState = {
  readonly cursor: Cursor;
  readonly remaining: number;
};

export function createCursor(text: string): Cursor {
  return {
    text,
    position: ZeroPosition,
  };
}

export function eof(cursor: Cursor): boolean {
  return cursor.position.offset >= cursor.text.length;
}

export function position(cursor: Cursor): SourcePosition {
  return cursor.position;
}

export function current(cursor: Cursor): string {
  return cursor.text[cursor.position.offset] ?? SpecialCharacters.empty;
}

export function startsWith(cursor: Cursor, value: string): boolean {
  return cursor.text.startsWith(value, cursor.position.offset);
}

function advanceOne(cursor: Cursor, char: string): Cursor {
  const nextChar = cursor.text[cursor.position.offset + 1] ?? SpecialCharacters.empty;
  return {
    text: cursor.text,
    position: advancePosition(cursor.position, { character: char, nextCharacter: nextChar }),
  };
}

function advanceDone(state: AdvanceState): boolean {
  return state.remaining <= 0 || eof(state.cursor);
}

function advanceStep(state: AdvanceState): AdvanceState {
  const char = current(state.cursor);

  return {
    cursor: advanceOne(state.cursor, char),
    remaining: state.remaining - 1,
  };
}

export function advanceCursor(cursor: Cursor, length = 1): Cursor {
  if (length === 1) {
    return eof(cursor) ? cursor : advanceOne(cursor, current(cursor));
  }

  return scan({
    state: { cursor, remaining: length },
    done: advanceDone,
    step: advanceStep,
  }).cursor;
}

export function advance(cursor: Cursor, length = 1): AdvanceResult {
  const end = advanceCursor(cursor, length);

  return {
    value: cursor.text.slice(cursor.position.offset, end.position.offset),
    cursor: end,
  };
}
