import { again, done, loop } from '../util/loop';
import type { HereDocDelimiter } from './hereDocumentTypes';

type LogicalLine = {
  readonly index: number;
  readonly line: string;
  readonly physicalStart: boolean;
};

function logicalLine(text: string, start: number, request: HereDocDelimiter): LogicalLine {
  return loop<LogicalLine, LogicalLine>(
    { index: start, line: '', physicalStart: true },
    (state) => {
      const { index, line } = state;

      if (index >= text.length) {
        return done(state);
      }

      const char = text[index];

      if (state.physicalStart && request.stripTabs && char === '\t') {
        return again({ ...state, index: index + 1 });
      }

      const current = { ...state, physicalStart: false };

      if (!request.quoted && char === '\\') {
        const next = text[index + 1];

        if (next === '\n' || (next === '\r' && text[index + 2] === '\n')) {
          return again({ ...current, index: index + (next === '\n' ? 2 : 3) });
        }

        if (next === '\\') {
          return again({ ...current, index: index + 2, line: `${line}\\\\` });
        }
      }

      return char === '\r' || char === '\n'
        ? done(current)
        : again({ ...current, index: index + 1, line: line + char });
    },
  );
}

/** ソース全文を保ちながら、論理的な終端行に対応する物理的な範囲を見つける。 */
export function hereDocEnd(
  text: string,
  start: number,
  request: HereDocDelimiter,
): {
  readonly start: number;
  readonly end: number;
} | null {
  return loop<
    number,
    {
      readonly start: number;
      readonly end: number;
    } | null
  >(start, (index) => {
    if (index >= text.length) {
      return done(null);
    }

    const line = logicalLine(text, index, request);
    const next =
      text[line.index] === '\r' && text[line.index + 1] === '\n'
        ? line.index + 2
        : line.index < text.length
          ? line.index + 1
          : line.index;

    return line.line === request.delimiter ? done({ start: index, end: next }) : again(next);
  });
}
