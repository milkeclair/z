import { advancePosition } from '../../source/advancePosition';
import { advanceTextPosition } from '../../source/advanceTextPosition';
import { type SourcePosition, ZeroPosition } from '../../source/location';

export type Cursor = {
  readonly text: string;
  readonly position: SourcePosition;
  readonly character: string;
  readonly advance: typeof advance;
  readonly read: typeof read;
};

export type ReadResult<Value> = {
  readonly value: Value;
  readonly cursor: Cursor;
};

export function createCursor(text: string): Cursor {
  return cursorAt(text, ZeroPosition);
}

function cursorAt(text: string, position: SourcePosition): Cursor {
  return { text, position, character: text[position.offset] ?? '', advance, read };
}

function advance(this: Cursor, length = 1): Cursor {
  if (length <= 0 || this.character === '') {
    return this;
  }

  const { text, position } = this;

  if (length === 1) {
    const nextCharacter = text[position.offset + 1] ?? '';

    return cursorAt(text, advancePosition(position, { character: this.character, nextCharacter }));
  }

  const end = Number.isFinite(length)
    ? Math.min(text.length, position.offset + Math.ceil(length))
    : text.length;

  return cursorAt(text, advanceTextPosition({ text, position, end }));
}

function read(this: Cursor, length = 1): ReadResult<string> {
  const cursor = this.advance(length);

  return { value: this.text.slice(this.position.offset, cursor.position.offset), cursor };
}
