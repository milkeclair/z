import { isHorizontalWhitespace } from '../../../../util/isHorizontalWhitespace';
import { arithmeticOpeningEnd } from '../../../../zshGrammar/continuation/arithmeticOpeningEnd';
import { delimitedEnd, hereDocHeader } from '../../../../zshGrammar/delimiters';
import type { Token } from '../../../token';
import type { Cursor, ReadResult } from '../../cursor';
import { advance, current, position } from '../../cursor';
import type { LexerDiagnostic } from '../../diagnostic';
import { type OperatorDefinition, readOperatorPrefix } from '../../operator';
import { expansionOpening } from '../context/opening';
import type { LexicalPosition } from '../context/position';
import type { LexicalContext } from '../context/scope';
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
    current(cursor) === '(' &&
    previous?.kind === 'word' &&
    previous.range.end.offset === position(cursor).offset &&
    !previous.value.endsWith('=') &&
    (previous.value.includes('*') ||
      previous.value.includes('?') ||
      cursor.text[position(cursor).offset + 1] === '#')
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

  const start = position(cursor);
  const end = delimitedEnd({ text: cursor.text, start: start.offset, kind: 'patternParen' });

  if (end === null) {
    return null;
  }

  const result = advance(cursor, end - start.offset);

  return singleToken({
    cursor: result.cursor,
    value: {
      kind: 'word',
      value: result.value,
      sourceFile,
      range: { start, end: position(result.cursor) },
      quoteKind: 'none',
    },
  });
}

// 終端語に先行する行区切りと空白は、終端語の解析を始める前に消費する。
function readLayout(cursor: Cursor, sourceFile: string): TokenReadResult | null {
  const line = readLine({ cursor, sourceFile });

  if (line) {
    return singleToken(line);
  } else if (isHorizontalWhitespace(current(cursor))) {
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

  if (header && header.end > position(cursor).offset) {
    return wordToken(
      readWord({
        cursor,
        sourceFile,
        isWordBoundary: (candidate) => position(candidate).offset >= header.end,
      }),
    );
  }

  // 終端語はコメントに見える場合もあるため、終端語の識別後にコメントを読む。
  if (current(cursor) === '#' && (context.kind === 'command' || context.kind === 'array')) {
    return singleToken(readComment({ cursor, sourceFile }));
  }

  return (
    readPattern({ cursor, previous: context.previous, sourceFile }) ??
    readLexeme(location, sourceFile)
  );
}

function operatorAt(
  cursor: Cursor,
  { kind, previous }: Pick<LexicalContext, 'kind' | 'previous'>,
): OperatorDefinition | null {
  const found = readOperatorPrefix(cursor.text, cursor.position.offset);

  if (found?.kind === 'arithmeticEnd' && kind !== 'arithmetic') {
    return { value: ')', kind: 'rightParen' };
  }

  if (
    found?.kind === 'leftParen' &&
    expansionOpening(previous, position(cursor).offset) === 'dollar'
  ) {
    const start = cursor.position.offset;
    const end = arithmeticOpeningEnd(cursor.text, start);

    if (end !== null) {
      return { value: cursor.text.slice(start, end), kind: 'arithmeticStart' };
    }
  }

  if (found?.kind === 'arithmeticStart') {
    const arithmetic = kind === 'arithmetic' || kind === 'math';
    const opening = expansionOpening(previous, position(cursor).offset);

    if (opening === 'process' || (arithmetic && opening !== 'dollar')) {
      return { value: '(', kind: 'leftParen' };
    }
  }

  return found;
}

function readLexeme({ cursor, context }: LexicalPosition, sourceFile: string): TokenReadResult {
  const operator = operatorAt(cursor, context);

  return operator
    ? singleToken(readOperator({ cursor, sourceFile, operator }))
    : wordToken(readWord({ cursor, sourceFile, isWordBoundary }));
}
