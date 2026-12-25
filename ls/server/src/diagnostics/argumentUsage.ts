import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { protocolRange } from '../protocol/range';
import { literalWord } from '../shellSemantics/literalWord';
import { simpleParameter } from '../shellSemantics/simpleParameter';
import { addValue } from '../util/collections';
import { readDecimal } from '../zshGrammar/decimal';
import { readVariableName } from '../zshGrammar/variableName';
import { documentationOf } from '../zshHydrator';
import type { AstNode, FunctionDefinitionNode, WordNode } from '../zshParser/ast';
import type { Diagnostics } from './type';

export type ArgumentUsage = {
  readonly positions: ReadonlySet<number>;
  readonly names: ReadonlySet<string>;
  readonly all: boolean;
  readonly uncertain: boolean;
};

type UsageNode = Extract<
  AstNode,
  { kind: 'simpleCommand' | 'word' | 'opaqueCommand' | 'unknown' | 'hereDocument' }
>;

function use(usage: ArgumentUsage, name: string): ArgumentUsage {
  if (name === '@' || name === '*') {
    return { ...usage, all: true };
  }

  return (readDecimal(name) ?? 0) === name.length
    ? { ...usage, positions: addValue(usage.positions, Number(name)) }
    : { ...usage, names: addValue(usage.names, name) };
}

function wordArgumentUsage(word: WordNode, usage: ArgumentUsage): ArgumentUsage {
  return word.parts.reduce((previous, part) => {
    if (part.kind === 'variableReference') {
      const current = use(previous, part.name.value);
      const rest = word.raw.slice(part.range.end.offset - word.range.start.offset);
      const close = rest.indexOf(']');

      return rest.startsWith('[') && close > 1 && readVariableName(rest, 1) === close
        ? use(current, rest.slice(1, close))
        : current;
    }

    if (part.kind === 'parameterExpansion') {
      const name = simpleParameter(part.raw);

      return name === null ? { ...previous, uncertain: true } : use(previous, name);
    }

    return part.kind === 'arithmeticExpansion' ? { ...previous, uncertain: true } : previous;
  }, usage);
}

export function observeArgumentUsage(usage: ArgumentUsage, node: UsageNode): ArgumentUsage {
  if (usage.all || usage.uncertain) {
    return usage;
  }

  const named =
    node.kind === 'simpleCommand' &&
    node.syntax.commandName &&
    literalWord(node.syntax.commandName.word) === 'z.arg.named'
      ? node.syntax.arguments[0] && literalWord(node.syntax.arguments[0])
      : null;
  const read = named ? use(usage, named) : usage;
  const words = node.kind === 'word' ? wordArgumentUsage(node, read) : read;
  const uncertain =
    node.kind === 'opaqueCommand' ||
    node.kind === 'unknown' ||
    (node.kind === 'hereDocument' && !node.header.quoted);

  return uncertain ? { ...words, uncertain: true } : words;
}

export function unusedArguments(
  definition: FunctionDefinitionNode,
  usage: ArgumentUsage,
): readonly Diagnostics[] {
  if (usage.all || usage.uncertain) {
    return [];
  }

  return (documentationOf(definition)?.parameters ?? []).flatMap(
    ({ parameter, syntax }): readonly Diagnostics[] => {
      const used =
        parameter.kind === 'positional'
          ? usage.positions.has(parameter.position)
          : parameter.kind === 'named'
            ? usage.names.has(parameter.name)
            : false;

      if (used) {
        return [];
      }

      const name =
        parameter.kind === 'positional'
          ? `$${parameter.position}`
          : parameter.kind === 'named'
            ? parameter.name
            : `$${parameter.name}`;

      return [
        {
          severity: DiagnosticSeverity.Warning,
          code: 'unused-argument',
          range: protocolRange(syntax.markerRange),
          message: `Argument '${name}' is never used.`,
          source: 'z-ls',
        },
      ];
    },
  );
}
