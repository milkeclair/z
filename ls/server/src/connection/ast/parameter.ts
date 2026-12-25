import type { FunctionTarget } from '../../refreshFunctions/target';
import { literalWord } from '../../shellSemantics/literalWord';
import { appendItems, collectArray } from '../../util/collections';
import type { FunctionParameter } from '../../zshHydrator';
import type { AstNode, SimpleCommandNode, WordNode } from '../../zshParser/ast';
import { foldAst } from '../../zshParser/astTraversal/fold';
import type { Cursor } from './cursor';
import { inside } from './cursor';

function parameterName(raw: string): string | null {
  if (!raw.startsWith('$')) {
    return null;
  }

  const name = raw[1] === '{' && raw.endsWith('}') ? raw.slice(2, -1) : raw.slice(1);

  if (
    name === '@' ||
    name === '*' ||
    (name.length > 0 && [...name].every((char) => char >= '0' && char <= '9'))
  ) {
    return name;
  }

  const bracket = name.indexOf('[');

  if (
    bracket > 0 &&
    name.endsWith(']') &&
    Array.from(name.slice(0, bracket)).every(
      (char, index) =>
        char === '_' ||
        (char >= 'a' && char <= 'z') ||
        (char >= 'A' && char <= 'Z') ||
        (index > 0 && char >= '0' && char <= '9'),
    )
  ) {
    const key = name.slice(bracket + 1, -1);

    if (
      key.length &&
      [...key].every(
        (char) =>
          char === '_' ||
          (char >= 'a' && char <= 'z') ||
          (char >= 'A' && char <= 'Z') ||
          (char >= '0' && char <= '9'),
      )
    ) {
      return key;
    }
  }

  return null;
}

function argumentByName(target: FunctionTarget, name: string | null): FunctionParameter | null {
  if (name === null) {
    return null;
  }

  return (
    target.info.args.find((arg) =>
      arg.kind === 'positional' ? arg.position === Number(name) : arg.name === name,
    ) ?? null
  );
}

function initializer(word: WordNode): string | null {
  const expansions = word.parts.filter(
    (part) => part.kind === 'variableReference' || part.kind === 'parameterExpansion',
  );

  if (expansions.length !== 1) {
    return null;
  }

  const expansion = expansions[0];
  const start = expansion.range.start.offset - word.range.start.offset;
  const end = expansion.range.end.offset - word.range.start.offset;
  const before = word.raw.slice(0, start);
  const after = word.raw.slice(end);

  const suffix = before === '"' && after.endsWith('"') ? after.slice(0, -1) : after;

  if (
    !(before === '' || before === '"') ||
    (suffix !== '' &&
      !(expansion.kind === 'variableReference' && suffix.startsWith('[') && suffix.endsWith(']')))
  ) {
    return null;
  }

  if (before === '"' && !after.endsWith('"')) {
    return null;
  }

  return expansion.kind === 'parameterExpansion'
    ? expansion.raw
    : `$${expansion.name.value}${suffix}`;
}

function namedReply(command: SimpleCommandNode, cursor: Cursor): string | null {
  const sublist = cursor.path
    .toReversed()
    .find(
      (node) => node.kind === 'sublist' && node.range.start.offset <= command.range.start.offset,
    );

  if (!sublist || sublist.kind !== 'sublist') {
    return null;
  }

  const index = sublist.rest.findIndex((rest) => rest.pipeline.first === command);

  if (index < 0 || sublist.rest[index].operator.type !== 'andIf') {
    return null;
  }

  const preceding = index === 0 ? sublist.first : sublist.rest[index - 1].pipeline;

  if (preceding.rest.length || preceding.first.kind !== 'simpleCommand') {
    return null;
  }

  const previous = preceding.first;

  if (
    !previous.syntax.commandName ||
    literalWord(previous.syntax.commandName.word) !== 'z.arg.named'
  ) {
    return null;
  }

  return previous.syntax.arguments[0] ? literalWord(previous.syntax.arguments[0]) : null;
}

function aliasArgument(
  target: FunctionTarget,
  cursor: Cursor,
  name: string,
): FunctionParameter | null {
  const allowed = new Set(cursor.path);

  type AliasState = {
    readonly result: FunctionParameter | null;
    readonly ancestors: ReadonlyArray<AstNode>;
  };

  return foldAst<AliasState>(target.definition.syntax.body, {
    initial: { result: null, ancestors: collectArray() },
    reduce: (previous, node, depth) => {
      const ancestors = appendItems(previous.ancestors.slice(0, depth), node);
      const aliasProgress = { ...previous, ancestors };

      if (node.range.start.offset >= cursor.offset || node.kind === 'functionDefinition') {
        return { accumulator: aliasProgress, control: 'skip' };
      }

      const scoped =
        node.kind === 'list' ||
        node.kind === 'subshellCommand' ||
        node.kind === 'commandSubstitution' ||
        node.kind === 'processSubstitution';

      if (scoped && !allowed.has(node)) {
        return { accumulator: aliasProgress, control: 'skip' };
      }

      if (node.kind !== 'simpleCommand') {
        return { accumulator: aliasProgress };
      }

      const declaration = node.semantic.role === 'declaration' ? node.semantic.declaration : null;
      const assignments =
        declaration?.assignments ?? (node.syntax.commandName ? [] : node.syntax.prefixAssignments);
      const result = assignments.reduce((current, assignment) => {
        if (assignment.name.value !== name || assignment.range.start.offset >= cursor.offset) {
          return current;
        }

        const raw = assignment.value ? initializer(assignment.value.value) : null;
        const key =
          raw === '$REPLY'
            ? namedReply(node, { ...cursor, path: ancestors })
            : raw
              ? parameterName(raw)
              : null;

        return assignment.operator === '=' && !assignment.subscript
          ? argumentByName(target, key)
          : null;
      }, aliasProgress.result);

      return {
        accumulator: {
          ancestors,
          result: declaration?.names.some((variable) => variable.value === name) ? null : result,
        },
      };
    },
  }).result;
}

export function parameterArgument(
  target: FunctionTarget,
  cursor: Cursor,
): FunctionParameter | null {
  for (const node of cursor.path.toReversed()) {
    if (!inside(node.range, cursor.offset)) {
      continue;
    }

    if (node.kind === 'parameterExpansion') {
      const direct = argumentByName(target, parameterName(node.raw));

      if (direct) {
        return direct;
      }

      const name = node.raw[1] === '{' && node.raw.endsWith('}') ? node.raw.slice(2, -1) : '';
      const identifier =
        name.length > 0 &&
        [...name].every(
          (char, index) =>
            char === '_' ||
            (char >= 'a' && char <= 'z') ||
            (char >= 'A' && char <= 'Z') ||
            (index > 0 && char >= '0' && char <= '9'),
        );

      return identifier ? aliasArgument(target, cursor, name) : null;
    }

    if (node.kind === 'variableReference') {
      return aliasArgument(target, cursor, node.name.value);
    }
  }

  return null;
}
