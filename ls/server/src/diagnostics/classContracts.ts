import { commandDispatch } from '../shellSemantics/commandDispatch';
import { literalWord } from '../shellSemantics/literalWord';
import { namedKey } from '../shellSemantics/namedKey';
import { zArgNamedKey } from '../shellSemantics/zArgNamedKey';
import { again, done, loop } from '../util/loop';
import { readVariableName } from '../zshGrammar/variableName';
import { ClassHydration } from '../zshHydrator/classes';
import {
  type DocumentedArgument,
  documentedArguments,
} from '../zshHydrator/documentation/arguments';
import type { ClassReferenceType, FunctionParameter } from '../zshHydrator/documentation/types';
import { documentationOf } from '../zshHydrator/documentationOf';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type {
  CommandNode,
  FunctionDefinitionNode,
  ListItemNode,
  ListNode,
  SimpleCommandNode,
  WordNode,
  WordPartNode,
} from '../zshParser/ast';
import { findAll } from '../zshParser/astTraversal/findAll';
import { locate } from '../zshParser/astTraversal/query';

const positionalPattern = /^[1-9][0-9]*$/;

function variableName(value: string | null): string | null {
  return value && readVariableName(value) === value.length ? value : null;
}

/** インスタンス参照として静的に追跡できる変数名または位置引数番号を取得する。 */
function classReferenceBinding(part: WordPartNode): string | null {
  if (part.kind === 'variableReference') {
    return part.name.value;
  }

  if (part.kind !== 'parameterExpansion') {
    return null;
  }

  const name =
    part.raw[1] === '{' && part.raw.endsWith('}') ? part.raw.slice(2, -1) : part.raw.slice(1);

  return part.raw.startsWith('$') && (variableName(name) || positionalPattern.test(name))
    ? name
    : null;
}

/** 静的に追跡できる単一の変数展開を、名前付き引数も含めて取得する。 */
function variableArgument(word: WordNode, key?: string): string | null {
  const part = word.parts.find((entry) => entry.kind !== 'stringLiteral');
  const binding = part && classReferenceBinding(part);

  if (!part || !binding) {
    return null;
  }

  const start = word.range.start.offset;
  const expansion = word.raw.slice(part.range.start.offset - start, part.range.end.offset - start);
  const prefix = key ? key + '=' : '';
  const value = prefix + expansion;
  const quotedExpansion = prefix + '"' + expansion + '"';

  return word.raw === value ||
    word.raw === '"' + value + '"' ||
    word.raw === quotedExpansion ||
    word.raw === '"' + quotedExpansion + '"'
    ? binding
    : null;
}

function commandName(command: SimpleCommandNode): string | null {
  return command.syntax.commandName &&
    commandDispatch(command.syntax.precommandModifiers).mode === 'default'
    ? literalWord(command.syntax.commandName.word)
    : null;
}

function classArguments(
  command: SimpleCommandNode,
  definition: FunctionDefinitionNode,
  isUncertain: (word: WordNode) => boolean,
) {
  const parameters = documentationOf(definition)?.parameters.map((doc) => doc.parameter) ?? [];

  if (!parameters.some((parameter) => parameter.annotation.classReference)) {
    return [];
  }

  const firstByParameter = new Map<
    FunctionParameter,
    DocumentedArgument & { readonly type: ClassReferenceType }
  >();

  for (const argument of documentedArguments(command.syntax.arguments, parameters, isUncertain)) {
    const { parameter } = argument;

    if (parameter.annotation.classReference && !firstByParameter.has(parameter)) {
      firstByParameter.set(parameter, { ...argument, type: parameter.annotation.classReference });
    }
  }

  return parameters.flatMap((parameter) => {
    const argument = firstByParameter.get(parameter);

    if (!argument) {
      return [];
    }

    const { word, key, uncertain, type } = argument;
    const reference = variableArgument(word, key);

    // 引数数が不明な位置でも、単一の変数参照として読める値は契約を調べられる。
    if (uncertain && !reference) {
      return [];
    }

    const literal = literalWord(word)?.slice(key ? key.length + 1 : 0) ?? null;
    const ownerName = type.access === 'owner' ? variableName(literal) : null;

    return [{ type, word, literal, ownerName, binding: ownerName ?? reference }];
  });
}

function declarationSource(
  command: SimpleCommandNode,
  name: string,
): { readonly source: string | null } | null {
  if (
    command.syntax.prefixAssignments.some((assignment) => assignment.target.name.value === name)
  ) {
    return { source: null };
  }

  if (command.semantic.role !== 'declaration') {
    return null;
  }

  const declaration = command.semantic.declaration;
  const assignment = declaration.assignments.find((entry) => entry.target.name.value === name);

  if (assignment) {
    return {
      source:
        declaration.kind === 'local' &&
        !declaration.options.some((option) => option.name.includes('g')) &&
        assignment.operator === '=' &&
        !assignment.target.subscript &&
        assignment.value
          ? variableArgument(assignment.value.value)
          : null,
    };
  }

  return declaration.names.some((entry) => entry.value === name) ? { source: null } : null;
}

type ArgumentAlias = { readonly source: string; readonly kind: 'named' | 'positional' };

function argumentAlias(
  lists: readonly ListNode[],
  definition: FunctionDefinitionNode,
  name: string,
  offset: number,
): ArgumentAlias | null {
  for (const list of lists.toReversed()) {
    for (const item of list.items.toReversed()) {
      if (
        item.range.end.offset > offset ||
        item.range.start.offset < definition.syntax.body.range.start.offset
      ) {
        continue;
      }

      const alias = aliasFromItem(item, name);

      if (alias !== undefined) {
        return alias;
      }
    }
  }

  return null;
}

// 同名の変数が再宣言されたら、以前の引数との対応は使えない。
function aliasFromItem({ sublist }: ListItemNode, name: string): ArgumentAlias | null | undefined {
  if (sublist.kind !== 'sublist' || sublist.first.rest.length || sublist.first.prefix?.modifier) {
    return undefined;
  }

  const head = sublist.first.first;
  const tail = sublist.rest[0];

  if (!tail && head.kind === 'simpleCommand') {
    const value = declarationSource(head, name);

    if (!value) {
      return undefined;
    }

    return value.source ? { source: value.source, kind: 'positional' } : null;
  }

  if (
    head.kind !== 'simpleCommand' ||
    sublist.rest.length !== 1 ||
    tail.operator.type !== 'andIf' ||
    tail.pipeline.rest.length ||
    tail.pipeline.prefix?.modifier ||
    tail.pipeline.first.kind !== 'simpleCommand'
  ) {
    return undefined;
  }

  const value = declarationSource(tail.pipeline.first, name);

  if (!value) {
    return undefined;
  }

  const key = zArgNamedKey(head);

  return key &&
    commandDispatch(head.syntax.precommandModifiers).mode === 'default' &&
    value.source === 'REPLY' &&
    head.syntax.arguments[1]?.raw === '"$@"'
    ? { source: key, kind: 'named' }
    : null;
}

/** 関数自身のコメントから、引数または引数を受け取ったローカル変数の契約を取得する。 */
function parameterAt(
  file: ZshFileHydration,
  binding: string,
  offset: number,
): FunctionParameter | null {
  const location = locate(file.indexes.query, offset);

  if (location?.kind !== 'syntax') {
    return null;
  }

  const definition = location.path.findLast((node) => node.kind === 'functionDefinition');

  if (!definition || ClassHydration.methodAt(file.indexes.classes, definition, offset)) {
    return null;
  }

  const parameters = documentationOf(definition)?.parameters.map((doc) => doc.parameter);

  if (!parameters?.some((parameter) => parameter.annotation.classReference)) {
    return null;
  }

  const alias = positionalPattern.test(binding)
    ? { source: binding, kind: 'positional' }
    : argumentAlias(
        location.path.filter((node) => node.kind === 'list'),
        definition,
        binding,
        offset,
      );

  if (!alias) {
    return null;
  }

  return (
    parameters.find(
      (parameter) =>
        parameter.annotation.classReference &&
        (alias.kind === 'named'
          ? parameter.kind === 'named' && parameter.name === alias.source
          : parameter.kind === 'positional' && String(parameter.position) === alias.source),
    ) ?? null
  );
}

const maxOwnershipDepth = 64;

type Pending = 'continues' | 'moved' | 'returns';

/** まだ移動していない経路だけを独立に調べる。 */
function beforeMove(
  file: ZshFileHydration,
  list: ListNode,
  parameter: FunctionParameter,
  depth: number,
): Pending {
  if (depth >= maxOwnershipDepth) {
    return 'returns';
  }

  for (const item of list.items) {
    if (item.sublist.kind !== 'sublist') {
      continue;
    }

    const pipeline = item.sublist.first;

    if (
      pipeline.rest.length ||
      pipeline.prefix?.modifier ||
      item.terminator?.type.startsWith('background')
    ) {
      continue;
    }

    const result = commandBeforeMove(file, pipeline.first, parameter, depth);

    if (result !== 'continues') {
      return result;
    }

    for (const tail of item.sublist.rest) {
      if (
        !tail.pipeline.rest.length &&
        !tail.pipeline.prefix?.modifier &&
        commandBeforeMove(file, tail.pipeline.first, parameter, depth) === 'returns'
      ) {
        return 'returns';
      }
    }
  }

  return 'continues';
}

function commandBeforeMove(
  file: ZshFileHydration,
  command: CommandNode,
  parameter: FunctionParameter,
  depth: number,
): Pending {
  switch (command.kind) {
    case 'simpleCommand':
      return simpleBeforeMove(file, command, parameter);
    case 'ifCommand':
      return branchesBeforeMove(file, command, parameter, depth);
    case 'groupCommand':
      if (!command.always) {
        return beforeMove(file, command.body, parameter, depth + 1);
      }
      break;
    case 'functionDefinition':
    case 'subshellCommand':
      return 'continues';
  }

  return findAll(command, 'simpleCommand').some((part) => commandName(part) === 'return')
    ? 'returns'
    : 'continues';
}

function simpleBeforeMove(
  file: ZshFileHydration,
  command: SimpleCommandNode,
  parameter: FunctionParameter,
): Pending {
  const name = commandName(command);

  if (name === 'return') {
    return 'returns';
  }

  if (name === 'exit') {
    return 'moved';
  }

  if (name !== 'z.cls.owner.move') {
    return 'continues';
  }

  if (
    command.syntax.arguments.length !== 2 ||
    !command.syntax.arguments.some((word) => namedKey(word) === 'to')
  ) {
    return 'continues';
  }

  const argument = command.syntax.arguments.find((word) => namedKey(word) === 'from');
  const binding = argument && variableArgument(argument, 'from');

  return binding && parameterAt(file, binding, command.range.start.offset) === parameter
    ? 'moved'
    : 'continues';
}

function mergeBranches(hasContinuation: boolean, alternative: Pending): Pending {
  if (alternative === 'returns') {
    return 'returns';
  }

  return hasContinuation || alternative === 'continues' ? 'continues' : 'moved';
}

function branchesBeforeMove(
  file: ZshFileHydration,
  command: Extract<CommandNode, { kind: 'ifCommand' }>,
  parameter: FunctionParameter,
  depth: number,
): Pending {
  return loop<{ readonly index: number; readonly continues: boolean }, Pending>(
    { index: 0, continues: false },
    ({ index, continues }) => {
      const branch = command.branches[index];

      if (!branch) {
        const alternative = command.elseBody
          ? beforeMove(file, command.elseBody, parameter, depth + 1)
          : 'continues';

        return done(mergeBranches(continues, alternative));
      }

      const condition = beforeMove(file, branch.condition, parameter, depth + 1);

      if (condition === 'returns') {
        return done('returns');
      }

      if (condition === 'moved') {
        return done(continues ? 'continues' : 'moved');
      }

      const body = beforeMove(file, branch.body, parameter, depth + 1);

      if (body === 'returns') {
        return done('returns');
      }

      return again({ index: index + 1, continues: continues || body === 'continues' });
    },
  );
}

function invalidOwnerParameters(file: ZshFileHydration, definition: FunctionDefinitionNode) {
  return (documentationOf(definition)?.parameters ?? []).filter(
    ({ parameter }) =>
      parameter.annotation.classReference?.access === 'owner' &&
      commandBeforeMove(file, definition.syntax.body, parameter, 0) !== 'moved',
  );
}

export const ClassContracts = {
  variableName,
  referenceBinding: classReferenceBinding,
  variableArgument,
  commandName,
  arguments: classArguments,
  parameterAt,
  invalidOwnerParameters,
};
