import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { protocolRange } from '../protocol/range';
import { stackValues } from '../util/stack';
import type { FunctionParameter } from '../zshHydrator/contracts';
import { documentationOf } from '../zshHydrator/documentationOf';
import type { FunctionDefinitionNode } from '../zshParser/ast';
import type { ArgumentUsage } from './argumentUsage';
import type { Diagnostics } from './type';

type UsedArguments = {
  readonly positions: ReadonlySet<number>;
  readonly names: ReadonlySet<string>;
};

function isUsed(parameter: FunctionParameter, used: UsedArguments): boolean {
  switch (parameter.kind) {
    case 'positional':
      return used.positions.has(parameter.position);
    case 'named':
      return used.names.has(parameter.name);
    case 'rest':
      return false;
  }
}

function argumentName(parameter: FunctionParameter): string {
  switch (parameter.kind) {
    case 'positional':
      return `$${parameter.position}`;
    case 'named':
      return parameter.name;
    case 'rest':
      return `$${parameter.name}`;
  }
}

function materializeUsage(usage: Extract<ArgumentUsage, { kind: 'tracked' }>): UsedArguments {
  const reads = Array.from(stackValues(usage.reads));

  return {
    positions: new Set(
      reads.flatMap((reference) => (reference.kind === 'positional' ? [reference.position] : [])),
    ),
    names: new Set(
      reads.flatMap((reference) => (reference.kind === 'named' ? [reference.name] : [])),
    ),
  };
}

/** 関数の解析が完了した時点で一度だけ使用状況を索引化し、文書化された引数と比較する。 */
export function unusedArguments(
  definition: FunctionDefinitionNode,
  usage: ArgumentUsage,
): readonly Diagnostics[] {
  const parameters = documentationOf(definition)?.parameters;

  if (usage.kind !== 'tracked' || !parameters?.length) {
    return [];
  }

  const used = materializeUsage(usage);

  return parameters.flatMap(({ parameter, syntax }): readonly Diagnostics[] =>
    isUsed(parameter, used)
      ? []
      : [
          {
            severity: DiagnosticSeverity.Warning,
            code: 'unused-argument',
            range: protocolRange(syntax.markerRange),
            message: `Argument '${argumentName(parameter)}' is never used.`,
            source: 'z-ls',
          },
        ],
  );
}
