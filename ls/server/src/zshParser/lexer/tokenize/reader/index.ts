import { isHorizontalWhitespace } from '../../../../util/isHorizontalWhitespace';
import { delimitedEnd, hereDocHeader } from '../../../../zshGrammar/delimiters';
import type { Token } from '../../../token';
import type { Cursor, ReadResult } from '../../cursor';

import type { LexerDiagnostic } from '../../diagnostic';
import type { LexicalPosition } from '../context/position';
import { isWordBoundary } from './boundary';
import { readComment } from './comment';
import { readHereDocuments } from './heredoc';
import { readLine } from './line';
import { readOperator } from './operator';
import { readWhitespace } from './whitespace';
import { readWord } from './word';

type TokenBatch = {
  readonly tokens: readonly Token[];
  readonly diagnostics: readonly LexerDiagnostic[];
};
type TokenReadResult = ReadResult<TokenBatch>;

function singleToken(result: ReadResult<Token>): TokenReadResult {
  return { cursor: result.cursor, value: { tokens: [result.value], diagnostics: [] } };
}

function wordToken(result: ReturnType<typeof readWord>): TokenReadResult {
  return {
    cursor: result.cursor,
    value: { tokens: [result.value.token], diagnostics: result.value.diagnostics },
  };
}

function startsPattern(cursor: Cursor, previous: Token | null): boolean {
  return (
    cursor.character === '(' &&
    previous?.kind === 'word' &&
    previous.range.end.offset === cursor.position.offset &&
    !previous.value.endsWith('=') &&
    (previous.value.includes('*') ||
      previous.value.includes('?') ||
      cursor.text[cursor.position.offset + 1] === '#')
  );
}

function readPattern({
  cursor,
  previous,
  sourceFile,
}: {
  readonly cursor: Cursor;
  readonly previous: Token | null;
  readonly sourceFile: string;
}): TokenReadResult | null {
  if (!startsPattern(cursor, previous)) {
    return null;
  }

  const start = cursor.position;
  const end = delimitedEnd({ text: cursor.text, start: start.offset, kind: 'patternParen' });

  if (end === null) {
    return null;
  }

  const result = cursor.read(end - start.offset);

  return singleToken({
    cursor: result.cursor,
    value: {
      kind: 'word',
      value: result.value,
      sourceFile,
      range: { start, end: result.cursor.position },
      quoteKind: 'none',
    },
  });
}

// 終端語に先行する行区切りと空白は、終端語の解析を始める前に消費する。
function readLayout(cursor: Cursor, sourceFile: string): TokenReadResult | null {
  const line = readLine({ cursor, sourceFile });

  if (line) {
    return singleToken(line);
  } else if (isHorizontalWhitespace(cursor.character)) {
    return singleToken(readWhitespace({ cursor, sourceFile }));
  } else {
    return null;
  }
}

export function readNext(location: LexicalPosition, sourceFile: string): TokenReadResult {
  const { cursor, context } = location;

  if (context.hereDocuments.isReady) {
    const result = readHereDocuments({
      cursor,
      requests: context.hereDocuments.pendingRequests,
      sourceFile,
    });

    return {
      cursor: result.cursor,
      value: { tokens: result.tokens, diagnostics: result.diagnostics },
    };
  }

  const layout = readLayout(cursor, sourceFile);

  if (layout) {
    return layout;
  }

  const pendingHeader = context.hereDocuments.awaitingDelimiter;
  const header = pendingHeader ? hereDocHeader(cursor.text, pendingHeader.operatorOffset) : null;

  if (header && header.end > cursor.position.offset) {
    return wordToken(
      readWord({
        cursor,
        sourceFile,
        isWordBoundary: (candidate) => candidate.position.offset >= header.end,
      }),
    );
  }

  // 終端語はコメントに見える場合もあるため、終端語の識別後にコメントを読む。
  if (cursor.character === '#' && (context.kind === 'command' || context.kind === 'array')) {
    return singleToken(readComment({ cursor, sourceFile }));
  }

  return (
    readPattern({ cursor, previous: context.previous, sourceFile }) ??
    readLexeme(location, sourceFile)
  );
}

function readLexeme(location: LexicalPosition, sourceFile: string): TokenReadResult {
  const operator = readOperator(location, sourceFile);

  return operator
    ? singleToken(operator)
    : wordToken(readWord({ cursor: location.cursor, sourceFile, isWordBoundary }));
}
