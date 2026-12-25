import { again, done, loop } from '../../../util/loop';
import type { Token, TokenizeOptions } from '../../token';
import { createCursor, eof, position } from '../cursor';
import type { LexerDiagnostic } from '../diagnostic';
import type { LexicalPosition } from './context/position';
import { createLexicalContext, type LexicalContext } from './context/scope';
import { readTokenizeStep } from './step';

type TokenizeResult = {
  readonly tokens: readonly Token[];
  readonly diagnostics: readonly LexerDiagnostic[];
};

export function tokenize(input: string, options: TokenizeOptions = {}): TokenizeResult {
  const sourceFile = options.sourceFile ?? '';
  const initial: LexicalPosition = {
    cursor: createCursor(input),
    context: createLexicalContext(),
  };
  const tokens: Token[] = [];
  const diagnostics: LexerDiagnostic[] = [];

  const location = loop(initial, (current) => {
    if (eof(current.cursor) && !current.context.hereDocuments.isReady) {
      return done(current);
    }

    const step = readTokenizeStep({ location: current, sourceFile });

    for (const token of step.tokens) {
      tokens.push(token);
    }

    for (const diagnostic of step.diagnostics) {
      diagnostics.push(diagnostic);
    }

    return again(step.next);
  });

  const end = position(location.cursor);
  tokens.push({ kind: 'eof', value: '', sourceFile, range: { start: end, end } });

  for (const diagnostic of unclosedHereDocuments(location.context, { sourceFile, end })) {
    diagnostics.push(diagnostic);
  }

  return { tokens, diagnostics };
}

function unclosedHereDocuments(
  context: LexicalContext | null,
  origin: { readonly sourceFile: string; readonly end: ReturnType<typeof position> },
): readonly LexerDiagnostic[] {
  const diagnostics: LexerDiagnostic[] = [];

  return loop(context, (scope) => {
    if (!scope) {
      return done(diagnostics);
    }

    for (const request of scope.hereDocuments.pendingRequests) {
      diagnostics.push({
        kind: 'unclosedHereDocument',
        message: `Missing here-document delimiter ${request.delimiter}`,
        sourceFile: origin.sourceFile,
        range: { start: origin.end, end: origin.end },
      });
    }

    return again(scope.parent);
  });
}
