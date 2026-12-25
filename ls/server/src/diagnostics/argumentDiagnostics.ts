import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { protocolRange } from '../protocol/range';
import { namedKey } from '../shellSemantics/namedKey';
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

  const named = new Set(
    parameters.filter((parameter) => parameter.kind === 'named').map((parameter) => parameter.name),
  );
  const suppliedNames = command.syntax.arguments.flatMap((word) => {
    const key = namedKey(word);

    return key && named.has(key) ? [key] : [];
  });
  const present = new Set(suppliedNames);
  const positional = command.syntax.arguments.length - suppliedNames.length;

  const range = protocolRange(mapRange(command.syntax.commandName?.range ?? command.range));
  const missing = parameters.filter(
    (parameter) =>
      parameter.kind === 'positional' && !parameter.optional && parameter.position > positional,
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
    parameter.kind === 'named' && !parameter.optional && !present.has(parameter.name)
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
