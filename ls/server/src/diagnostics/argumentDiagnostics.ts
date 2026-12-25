import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { missingArguments } from '../functionResolution/missingArguments';
import { suppliedArguments } from '../functionResolution/suppliedArguments';
import { protocolRange } from '../protocol/range';
import type { FunctionParameter } from '../zshHydrator/contracts';
import type { WordNode } from '../zshParser/ast';
import type { SourceRange } from '../zshParser/source/location';
import type { ResolutionContext } from './resolutionContext';
import type { Diagnostics } from './type';
import { uncertainWord } from './uncertainWord';

export type CallArguments = {
  readonly words: readonly WordNode[];
  readonly range: SourceRange;
};

export function argumentDiagnostics({
  call,
  parameters,
  context,
  mapRange,
}: {
  readonly call: CallArguments;
  readonly parameters: readonly FunctionParameter[];
  readonly context: ResolutionContext;
  readonly mapRange: (range: SourceRange) => SourceRange;
}): readonly Diagnostics[] {
  if (!parameters.length || call.words.some((word) => uncertainWord(word, context))) {
    return [];
  }

  const missing = missingArguments(parameters, suppliedArguments(call.words, parameters));

  if (!missing.positional.length && !missing.named.length) {
    return [];
  }

  const range = protocolRange(mapRange(call.range));
  const positional: readonly Diagnostics[] = missing.positional.length
    ? [
        {
          severity: DiagnosticSeverity.Error,
          code: 'missing-positional-argument',
          range,
          source: 'z-ls',
          message: `Missing required argument(s): ${missing.positional.map((position) => `$${position}`).join(', ')}`,
        },
      ]
    : [];
  const named: readonly Diagnostics[] = missing.named.map((name) => ({
    severity: DiagnosticSeverity.Error,
    code: 'missing-named-argument',
    range,
    source: 'z-ls',
    message: `Missing required named argument: ${name}`,
  }));

  return [...positional, ...named];
}
