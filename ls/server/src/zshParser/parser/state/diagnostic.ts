import type { ParserDiagnosticKind } from '../../ast';
import type { Token } from '../../lexer';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { appendDiagnostics } from '../diagnostic';
import { tokenCursor } from './cursor';
import type { ParseState } from './types';

export function addDiagnostic({
  parseState,
  kind,
  message,
  tokens,
}: {
  readonly parseState: ParseState;
  readonly kind: ParserDiagnosticKind;
  readonly message: string;
  readonly tokens: readonly Token[];
}): ParseState {
  if (parseState.stopped) {
    return parseState;
  }

  return {
    ...parseState,
    observations: {
      ...parseState.observations,
      diagnostics: appendDiagnostics(parseState.observations.diagnostics, [
        {
          kind,
          message,
          sourceFile: parseState.source.sourceFile,
          range: rangeFromTokens(tokens, tokenCursor(parseState).token.range),
        },
      ]),
    },
  };
}
