import { advancePosition } from '../../source/advancePosition';
import { advanceTextPosition } from '../../source/advanceTextPosition';
import { type SourcePosition, ZeroPosition } from '../../source/location';

export type Cursor = {
  readonly text: string;
  readonly position: SourcePosition;
};

export type ReadResult<Value> = {
  readonly value: Value;
  readonly cursor: Cursor;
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
  return cursor.text[cursor.position.offset] ?? '';
}

export function startsWith(cursor: Cursor, value: string): boolean {
  return cursor.text.startsWith(value, cursor.position.offset);
}

function advanceOne(cursor: Cursor, char: string): Cursor {
  const nextChar = cursor.text[cursor.position.offset + 1] ?? '';

  return {
    text: cursor.text,
    position: advancePosition(cursor.position, { character: char, nextCharacter: nextChar }),
  };
}

export function advanceCursor(cursor: Cursor, length = 1): Cursor {
  if (length <= 0 || eof(cursor)) {
    return cursor;
  }

  if (length === 1) {
    return advanceOne(cursor, current(cursor));
  }

  const end = Number.isFinite(length)
    ? Math.min(cursor.text.length, cursor.position.offset + Math.ceil(length))
    : cursor.text.length;

  return {
    text: cursor.text,
    position: advanceTextPosition({ text: cursor.text, position: cursor.position, end }),
  };
}

export function advance(cursor: Cursor, length = 1): ReadResult<string> {
  const end = advanceCursor(cursor, length);

  return {
    value: cursor.text.slice(cursor.position.offset, end.position.offset),
    cursor: end,
  };
}
