import { namedKey } from '../shellSemantics/namedKey';
import { again, done, loop } from '../util/loop';
import type { FunctionParameter } from '../zshHydrator/contracts';
import { documentationOf } from '../zshHydrator/documentationOf';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type {
  CommandNode,
  FunctionDefinitionNode,
  ListNode,
  SimpleCommandNode,
} from '../zshParser/ast';
import { findAll } from '../zshParser/astTraversal/findAll';
import { commandName } from './commandName';
import { parameterAt } from './parameterAt';
import { variableArgument } from './variableArgument';

const maxOwnershipDepth = 64;

type Pending = 'continues' | 'moved' | 'returns';

/** まだ移動していない経路だけを独立に調べる。 */
function beforeMove({
  file,
  list,
  parameter,
  depth,
}: {
  readonly file: ZshFileHydration;
  readonly list: ListNode;
  readonly parameter: FunctionParameter;
  readonly depth: number;
}): Pending {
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

    const result = commandBeforeMove({ file, command: pipeline.first, parameter, depth });

    if (result !== 'continues') {
      return result;
    }

    for (const tail of item.sublist.rest) {
      if (
        !tail.pipeline.rest.length &&
        !tail.pipeline.prefix?.modifier &&
        commandBeforeMove({ file, command: tail.pipeline.first, parameter, depth }) === 'returns'
      ) {
        return 'returns';
      }
    }
  }

  return 'continues';
}

function commandBeforeMove({
  file,
  command,
  parameter,
  depth,
}: {
  readonly file: ZshFileHydration;
  readonly command: CommandNode;
  readonly parameter: FunctionParameter;
  readonly depth: number;
}): Pending {
  switch (command.kind) {
    case 'simpleCommand':
      return simpleBeforeMove({ file, command, parameter });
    case 'ifCommand':
      return branchesBeforeMove({ file, command, parameter, depth });
    case 'groupCommand':
      if (!command.always) {
        return beforeMove({ file, list: command.body, parameter, depth: depth + 1 });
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

function simpleBeforeMove({
  file,
  command,
  parameter,
}: {
  readonly file: ZshFileHydration;
  readonly command: SimpleCommandNode;
  readonly parameter: FunctionParameter;
}): Pending {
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

  return binding && parameterAt({ file, binding, offset: command.range.start.offset }) === parameter
    ? 'moved'
    : 'continues';
}

function mergeBranches(hasContinuation: boolean, alternative: Pending): Pending {
  if (alternative === 'returns') {
    return 'returns';
  }

  return hasContinuation || alternative === 'continues' ? 'continues' : 'moved';
}

function branchesBeforeMove({
  file,
  command,
  parameter,
  depth,
}: {
  readonly file: ZshFileHydration;
  readonly command: Pick<Extract<CommandNode, { kind: 'ifCommand' }>, 'branches' | 'elseBody'>;
  readonly parameter: FunctionParameter;
  readonly depth: number;
}): Pending {
  return loop<{ readonly index: number; readonly continues: boolean }, Pending>(
    { index: 0, continues: false },
    ({ index, continues }) => {
      const branch = command.branches[index];

      if (!branch) {
        const alternative = command.elseBody
          ? beforeMove({ file, list: command.elseBody, parameter, depth: depth + 1 })
          : 'continues';

        return done(mergeBranches(continues, alternative));
      }

      const condition = beforeMove({ file, list: branch.condition, parameter, depth: depth + 1 });

      if (condition === 'returns') {
        return done('returns');
      }

      if (condition === 'moved') {
        return done(continues ? 'continues' : 'moved');
      }

      const body = beforeMove({ file, list: branch.body, parameter, depth: depth + 1 });

      if (body === 'returns') {
        return done('returns');
      }

      return again({ index: index + 1, continues: continues || body === 'continues' });
    },
  );
}

export function invalidOwnerParameters(file: ZshFileHydration, definition: FunctionDefinitionNode) {
  return (documentationOf(definition)?.parameters ?? []).filter(
    ({ parameter }) =>
      parameter.annotation.classReference?.access === 'owner' &&
      commandBeforeMove({ file, command: definition.syntax.body, parameter, depth: 0 }) !== 'moved',
  );
}
