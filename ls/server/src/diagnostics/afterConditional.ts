import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { ListItemNode } from '../zshParser/ast';
import { locate } from '../zshParser/astTraversal/query';
import { commandName } from './commandName';
import type { Move } from './moveTypes';
import { standaloneCommand } from './standaloneCommand';

function exitsAfter(item: ListItemNode, offset: number) {
  if (item.range.start.offset <= offset) {
    return false;
  }

  const command = standaloneCommand(item);
  const name = command && commandName(command);

  return name === 'return' || name === 'exit';
}

export function afterConditional(
  file: Pick<ZshFileHydration, 'indexes'>,
  offset: number,
): Move['position']['conditional'] {
  const location = locate(file.indexes.query, offset);

  if (location?.kind !== 'syntax') {
    return null;
  }

  const path = location.path;
  const branch = path.findLastIndex((node) => node.kind === 'ifCommand');

  if (
    branch < 0 ||
    path
      .slice(branch + 1)
      .some(
        (node) =>
          node.kind === 'subshellCommand' ||
          node.kind === 'functionDefinition' ||
          node.kind === 'commandSubstitution' ||
          node.kind === 'processSubstitution',
      )
  ) {
    return null;
  }

  const arm = path.slice(branch + 1).find((node) => node.kind === 'ifBranch');
  const condition =
    arm?.condition.items.length === 1 ? standaloneCommand(arm.condition.items[0]) : null;

  if (condition && commandName(condition) === 'false' && !condition.syntax.arguments.length) {
    return null;
  }

  const branchLists = path.slice(branch + 1).filter((node) => node.kind === 'list');

  if (branchLists.some((list) => list.items.some((item) => exitsAfter(item, offset)))) {
    return null;
  }

  const parent = path.slice(0, branch).findLast((node) => node.kind === 'list');
  const command = path[branch];

  return parent ? { list: parent, offset: command.range.end.offset } : null;
}
