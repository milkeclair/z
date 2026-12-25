import { again, done, loop } from '../util/loop';

/** 終端行の識別と本文に適用する引用・タブの規則。 */
export type HereDocDelimiter = {
  readonly delimiter: string;
  readonly quoted: boolean;
  readonly stripTabs: boolean;
};

/** 対応する開始演算子を持つ本文の読み取り要求。 */
export type HereDocRequest = HereDocDelimiter & {
  readonly operatorOffset: number;
};

/** 本文と終端のトークンが共有する読み取り結果。 */
export type HereDocMetadata = HereDocRequest & {
  readonly closed: boolean;
};

type HereDocInput = {
  readonly text: string;
  readonly start: number;
  readonly rules: HereDocDelimiter;
};

type LogicalLine = {
  readonly index: number;
  readonly delimiterOffset: number | null;
  readonly physicalStart: boolean;
};

function matchFragment(
  delimiter: string,
  fragment: { readonly offset: number | null; readonly text: string },
): number | null {
  const { offset, text } = fragment;

  return offset !== null && delimiter.startsWith(text, offset) ? offset + text.length : null;
}

const CONTINUED_LF = '\\\n';
const CONTINUED_CRLF = '\\\r\n';
const ESCAPED_BACKSLASH = '\\\\';

/** 非引用の本文では、改行継続を除き、対になったバックスラッシュを一度に読む。 */
function unquotedEscape(
  text: string,
  index: number,
): { readonly width: number; readonly text: string } | null {
  if (text.startsWith(CONTINUED_LF, index)) {
    return { width: CONTINUED_LF.length, text: '' };
  }

  if (text.startsWith(CONTINUED_CRLF, index)) {
    return { width: CONTINUED_CRLF.length, text: '' };
  }

  return text.startsWith(ESCAPED_BACKSLASH, index)
    ? { width: ESCAPED_BACKSLASH.length, text: ESCAPED_BACKSLASH }
    : null;
}

function logicalLine({ text, start, rules }: HereDocInput): LogicalLine {
  return loop<LogicalLine, LogicalLine>(
    { index: start, delimiterOffset: 0, physicalStart: true },
    (progress) => {
      const { index, delimiterOffset } = progress;

      if (index >= text.length) {
        return done(progress);
      }

      const char = text[index];

      if (progress.physicalStart && rules.stripTabs && char === '\t') {
        return again({ ...progress, index: index + 1 });
      }

      const current = { ...progress, physicalStart: false };

      const escaped = !rules.quoted && char === '\\' ? unquotedEscape(text, index) : null;

      if (escaped) {
        return again({
          ...current,
          index: index + escaped.width,
          delimiterOffset: matchFragment(rules.delimiter, {
            offset: delimiterOffset,
            text: escaped.text,
          }),
        });
      }

      return char === '\r' || char === '\n'
        ? done(current)
        : again({
            ...current,
            index: index + 1,
            delimiterOffset: matchFragment(rules.delimiter, {
              offset: delimiterOffset,
              text: char,
            }),
          });
    },
  );
}

function afterLineBreak(text: string, index: number): number {
  if (text.startsWith('\r\n', index)) {
    return index + '\r\n'.length;
  }

  return index < text.length ? index + 1 : index;
}

/** 本文を複製せず、論理的な終端行に対応する物理的な範囲を見つける。 */
export function hereDocEnd(input: HereDocInput): {
  readonly start: number;
  readonly end: number;
} | null {
  const { text, start, rules } = input;

  return loop<number, { readonly start: number; readonly end: number } | null>(start, (index) => {
    if (index >= text.length) {
      return done(null);
    }

    const line = logicalLine({ text, start: index, rules });
    const next = afterLineBreak(text, line.index);

    return line.delimiterOffset === rules.delimiter.length
      ? done({ start: index, end: next })
      : again(next);
  });
}
