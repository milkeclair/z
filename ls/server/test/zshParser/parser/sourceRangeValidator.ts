import type { SourcePosition, SourceRange } from '../../../src/zshParser/source/location';

export function sourceRangeValidator(source: string) {
  const lines = [
    0,
    ...source.matchAll(/\r\n|[\r\n]/g).map((newline) => newline.index + newline[0].length),
  ];

  function validPosition(position: SourcePosition): boolean {
    if (
      !Number.isSafeInteger(position.offset) ||
      position.offset < 0 ||
      position.offset > source.length
    ) {
      return false;
    }

    if (
      !Number.isSafeInteger(position.line) ||
      position.line < 0 ||
      position.line >= lines.length
    ) {
      return false;
    }

    const start = lines[position.line];
    const end = lines[position.line + 1] ?? source.length + 1;

    return (
      start <= position.offset &&
      position.offset < end &&
      position.character === position.offset - start
    );
  }

  function validRange(range: SourceRange): boolean {
    return (
      validPosition(range.start) &&
      validPosition(range.end) &&
      range.start.offset <= range.end.offset
    );
  }

  return validRange;
}
