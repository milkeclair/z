import type { ListItemNode, PipelineNode, SimpleCommandNode } from '../zshParser/ast';
import { commandName } from './commandName';
import { standaloneCommand } from './standaloneCommand';

function simplePipelineCommand(pipeline: PipelineNode): SimpleCommandNode | null {
  const { first, prefix, rest } = pipeline;

  return !prefix?.modifier && rest.length === 0 && first.kind === 'simpleCommand' ? first : null;
}

export function moveCommand(item: ListItemNode): SimpleCommandNode | null {
  const direct = standaloneCommand(item);

  if (direct) {
    return direct;
  }

  const { sublist, terminator } = item;

  if (
    sublist.kind !== 'sublist' ||
    sublist.rest.length !== 1 ||
    (terminator && terminator.type !== 'newline' && terminator.type !== 'semicolon')
  ) {
    return null;
  }

  const move = simplePipelineCommand(sublist.first);
  const guard = sublist.rest[0];

  if (!move || guard.operator.type !== 'orIf') {
    return null;
  }

  const failureCommand = simplePipelineCommand(guard.pipeline);
  const failure = failureCommand && commandName(failureCommand);

  return failure === 'return' || failure === 'exit' ? move : null;
}
