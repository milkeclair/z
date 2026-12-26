import type { SourceRange } from '../zshParser/source/location';

export function protocolRange(range: SourceRange) {
  return {
    start: { line: range.start.line, character: range.start.character },
    end: { line: range.end.line, character: range.end.character },
  };
}
