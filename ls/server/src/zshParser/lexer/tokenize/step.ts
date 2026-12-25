import type { Token } from '../../token';
import { position } from '../cursor';
import type { LexerDiagnostic } from '../diagnostic';
import { emptyHereDocs } from './context/hereDocumentQueue';
import type { LexicalPosition } from './context/position';
import { advanceLexicalContext } from './context/transition';
import { readNext } from './reader';

type TokenizeStep = {
  readonly tokens: readonly Token[];
  readonly diagnostics: readonly LexerDiagnostic[];
  readonly next: LexicalPosition;
};

export function readTokenizeStep({
  location,
  sourceFile,
}: {
  readonly location: LexicalPosition;
  readonly sourceFile: string;
}): TokenizeStep {
  const result = readNext(location, sourceFile);
  const context = location.context.hereDocuments.isReady
    ? {
        ...location.context,
        previous: result.value.tokens.at(-1) ?? location.context.previous,
        hereDocuments: emptyHereDocs(),
      }
    : result.value.tokens.reduce(advanceLexicalContext, location.context);
  const closesContext = result.value.tokens.some(
    (token) => token.kind === 'operator' && token.operatorKind === location.context.close,
  );
  const unclosed: readonly LexerDiagnostic[] = closesContext
    ? location.context.hereDocuments.pendingRequests.map((request) => ({
        kind: 'unclosedHereDocument',
        message: `Missing here-document delimiter ${request.delimiter}`,
        sourceFile,
        range: { start: position(location.cursor), end: position(result.cursor) },
      }))
    : [];

  return {
    next: { context, cursor: result.cursor },
    tokens: result.value.tokens,
    diagnostics: [...result.value.diagnostics, ...unclosed],
  };
}
