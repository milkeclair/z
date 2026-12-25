import type { ParserDiagnosticKind } from '../../ast';
import type { Token } from '../../lexer';
import { rangeFromTokens } from '../../source/rangeFromTokens';
import { appendDiagnostics } from '../diagnostic';
import { currentToken } from './cursor';
import type { ParseState } from './types';

export function addDiagnostic({
  state,
  kind,
  message,
  tokens,
}: {
  readonly state: ParseState;
  readonly kind: ParserDiagnosticKind;
  readonly message: string;
  readonly tokens: readonly Token[];
}): ParseState {
  if (state.stopped) {
    return state;
  }

  return {
    ...state,
    observations: {
      ...state.observations,
      diagnostics: appendDiagnostics(state.observations.diagnostics, [
        {
          kind,
          message,
          sourceFile: state.source.sourceFile,
          range: rangeFromTokens(tokens, currentToken(state).range),
        },
      ]),
    },
  };
}
