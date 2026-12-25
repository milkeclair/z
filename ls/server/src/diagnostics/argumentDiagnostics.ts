import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { suppliedArguments } from '../functionResolution/suppliedArguments';
import { protocolRange } from '../protocol/range';
import { documentationOf } from '../zshHydrator';
import type { FunctionDefinitionNode, SimpleCommandNode } from '../zshParser/ast';
import type { SourceRange } from '../zshParser/source/location';
import type { ResolutionContext } from './commandResolution';
import type { Diagnostics } from './type';
import { uncertainWord } from './uncertainWord';

export function argumentDiagnostics({
  command,
  definition,
  context,
  mapRange,
}: {
  readonly command: SimpleCommandNode;
  readonly definition: FunctionDefinitionNode;
  readonly context: ResolutionContext;
  readonly mapRange: (range: SourceRange) => SourceRange;
}): readonly Diagnostics[] {
  const parameters = (documentationOf(definition)?.parameters ?? []).map(
    ({ parameter }) => parameter,
  );

  if (!parameters.length || command.syntax.arguments.some((word) => uncertainWord(word, context))) {
    return [];
  }

  const supplied = suppliedArguments(command.syntax.arguments, parameters);

  const range = protocolRange(mapRange(command.syntax.commandName?.range ?? command.range));
  const missing = parameters.filter(
    (parameter) =>
      parameter.kind === 'positional' &&
      !parameter.optional &&
      parameter.position > supplied.positional,
  );

  const positionalDiagnostics: readonly Diagnostics[] = missing.length
    ? [
        {
          severity: DiagnosticSeverity.Error,
          code: 'missing-positional-argument',
          range,
          source: 'z-ls',
          message:
            'Missing required argument(s): ' +
            missing
              .map((parameter) => (parameter.kind === 'positional' ? `$${parameter.position}` : ''))
              .join(', '),
        },
      ]
    : [];
  const namedDiagnostics = parameters.flatMap((parameter): readonly Diagnostics[] =>
    parameter.kind === 'named' && !parameter.optional && !supplied.named.has(parameter.name)
      ? [
          {
            severity: DiagnosticSeverity.Error,
            code: 'missing-named-argument',
            range,
            source: 'z-ls',
            message: `Missing required named argument: ${parameter.name}`,
          },
        ]
      : [],
  );

  return [...positionalDiagnostics, ...namedDiagnostics];
}
