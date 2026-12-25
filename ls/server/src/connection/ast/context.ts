import { resolveFunction } from '../../functionResolution/resolve';
import type { FunctionArgument } from '../../refreshFunctions/functionInfo';
import type { FunctionSnapshot } from '../../refreshFunctions/main';
import type { FunctionTarget } from '../../refreshFunctions/target';
import { functionCommand } from '../../shellSemantics/functionCommand';
import { literalWord } from '../../shellSemantics/literalWord';
import { namedKey } from '../../shellSemantics/namedKey';
import { addValue, makeSet, takeWhile } from '../../util/collections';
import type { FunctionDefinitionNode, WordNode } from '../../zshParser/ast';
import type { Cursor } from './cursor';
import { callAt, inside } from './cursor';

export function declarationAt(snapshot: FunctionSnapshot, cursor: Cursor): FunctionTarget | null {
  for (const node of cursor.path.toReversed()) {
    if (node.kind !== 'functionDefinition') {
      continue;
    }

    const word = node.syntax.header.names.find((name) => inside(name.range, cursor.offset));

    if (!word) {
      return null;
    }

    const name = literalWord(word);

    return name
      ? ((cursor.program?.scope.targets ?? cursor.targets ?? snapshot.targets)
          .get(name)
          ?.find((target) => target.nameNode === word) ?? null)
      : null;
  }

  return null;
}

export function ownerFunction(snapshot: FunctionSnapshot, cursor: Cursor): FunctionTarget | null {
  const definition = cursor.path
    .toReversed()
    .find((node): node is FunctionDefinitionNode => node.kind === 'functionDefinition');

  if (!definition) {
    return null;
  }

  for (const word of definition.syntax.header.names) {
    const name = literalWord(word);
    const target = name
      ? (cursor.program?.scope.targets ?? cursor.targets ?? snapshot.targets)
          .get(name)
          ?.find((candidate) => candidate.definition === definition)
      : null;

    if (target) {
      return target;
    }
  }

  return null;
}

export function calledFunction(snapshot: FunctionSnapshot, cursor: Cursor): FunctionTarget | null {
  const command = callAt(cursor);

  if (!command?.syntax.commandName || !functionCommand(command)) {
    return null;
  }

  const name = literalWord(command.syntax.commandName.word);

  return name
    ? resolveFunction(snapshot.targets, name, {
        sourceFile: cursor.file.sourceFile,
        offset: cursor.offset,
        scope: cursor.program?.scope,
        targets: cursor.targets,
      })
    : null;
}

export function targetAtName(
  snapshot: FunctionSnapshot,
  cursor: Cursor,
): {
  readonly target: FunctionTarget;
  readonly word: WordNode;
} | null {
  const declared = declarationAt(snapshot, cursor);

  if (declared) {
    return { target: declared, word: declared.nameNode };
  }

  const command = callAt(cursor);
  const word = command?.syntax.commandName?.word;

  if (!word || !inside(word.range, cursor.offset)) {
    return null;
  }

  const target = calledFunction(snapshot, cursor);

  return target ? { target, word } : null;
}

export function argumentAt(cursor: Cursor): WordNode | null {
  return callAt(cursor)?.syntax.arguments.find((word) => inside(word.range, cursor.offset)) ?? null;
}

export function activeArgument(
  target: FunctionTarget,
  cursor: Cursor,
): {
  readonly argument: FunctionArgument;
  readonly index: number;
} | null {
  const command = callAt(cursor);

  if (
    !command?.syntax.commandName ||
    cursor.offset <= command.syntax.commandName.range.end.offset
  ) {
    return null;
  }

  const current = argumentAt(cursor);
  const args = target.info.args;
  const key = current
    ? (namedKey(current) ?? (current.quoteKind === 'none' ? literalWord(current) : null))
    : null;
  const named = args.findIndex((arg) => arg.isNamed && arg.name === key);

  if (named >= 0) {
    return { argument: args[named], index: named };
  }

  const supplied = takeWhile(
    Iterator.from(command.syntax.arguments),
    (word) => word !== current && word.range.start.offset < cursor.offset,
  ).reduce(
    (previous, word) => {
      const candidate = namedKey(word);

      return candidate && args.some((argument) => argument.isNamed && argument.name === candidate)
        ? { ...previous, used: addValue(previous.used, candidate) }
        : { ...previous, position: previous.position + 1 };
    },
    { used: makeSet<string>(), position: 1 },
  );
  const positional = args.findIndex(
    (argument) => !argument.isNamed && argument.position === supplied.position,
  );
  const rest =
    positional >= 0
      ? positional
      : args.findIndex(
          (argument) => !argument.isNamed && (argument.name === '@' || argument.name === '*'),
        );
  const index =
    rest >= 0
      ? rest
      : args.findIndex((argument) => argument.isNamed && !supplied.used.has(argument.name));

  return index < 0 ? null : { argument: args[index], index };
}
