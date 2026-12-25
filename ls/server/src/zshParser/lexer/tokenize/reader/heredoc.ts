import { pushStack, type Stack, stackInsertionOrder } from '../../../../util/stack';
import { hereDocEnd } from '../../../../zshGrammar/hereDocument';
import type { HereDocRequest } from '../../../../zshGrammar/hereDocument/contracts';
import type { Token } from '../../../token';
import type { Cursor } from '../../cursor';
import { advance, position } from '../../cursor';
import { type LexerDiagnostic, unclosedHereDoc } from '../../diagnostic';

export function readHereDocuments({
  cursor,
  requests,
  sourceFile,
}: {
  readonly cursor: Cursor;
  readonly requests: readonly HereDocRequest[];
  readonly sourceFile: string;
}) {
  const initial: {
    readonly cursor: Cursor;
    readonly tokens: Stack<readonly Token[]> | null;
    readonly diagnostics: Stack<readonly LexerDiagnostic[]> | null;
  } = { cursor, tokens: null, diagnostics: null };
  const result = requests.reduce<typeof initial>((progress, request) => {
    const parsed = readHereDocument({ cursor: progress.cursor, request, sourceFile });

    return {
      cursor: parsed.cursor,
      tokens: pushStack(parsed.tokens, progress.tokens),
      diagnostics: parsed.diagnostics.length
        ? pushStack(parsed.diagnostics, progress.diagnostics)
        : progress.diagnostics,
    };
  }, initial);

  return {
    cursor: result.cursor,
    tokens: stackInsertionOrder(result.tokens).flat(),
    diagnostics: stackInsertionOrder(result.diagnostics).flat(),
  };
}

function readHereDocument({
  cursor,
  request,
  sourceFile,
}: {
  readonly cursor: Cursor;
  readonly request: HereDocRequest;
  readonly sourceFile: string;
}): {
  readonly cursor: Cursor;
  readonly tokens: readonly Token[];
  readonly diagnostics: readonly LexerDiagnostic[];
} {
  const start = position(cursor);
  const endingRange = hereDocEnd({ text: cursor.text, start: start.offset, rules: request });
  const delimiterStart = endingRange?.start ?? -1;
  const delimiterEnd = endingRange?.end ?? cursor.text.length;
  const bodyEnd = delimiterStart < 0 ? cursor.text.length : delimiterStart;

  const body = advance(cursor, bodyEnd - start.offset);
  const metadata = { ...request, closed: delimiterStart >= 0 };
  const bodyToken: Token = {
    kind: 'hereDocBody',
    value: body.value,
    sourceFile,
    range: { start, end: position(body.cursor) },
    hereDoc: metadata,
  };

  if (delimiterStart < 0) {
    return {
      cursor: body.cursor,
      tokens: [bodyToken],
      diagnostics: [
        unclosedHereDoc({
          sourceFile,
          delimiter: request.delimiter,
          range: { start, end: position(body.cursor) },
        }),
      ],
    };
  }

  const ending = advance(body.cursor, delimiterEnd - delimiterStart);
  const endToken: Token = {
    kind: 'hereDocEnd',
    value: ending.value,
    sourceFile,
    range: { start: position(body.cursor), end: position(ending.cursor) },
    hereDoc: metadata,
  };

  return { cursor: ending.cursor, tokens: [bodyToken, endToken], diagnostics: [] };
}
