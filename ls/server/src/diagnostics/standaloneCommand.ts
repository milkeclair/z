import { standalonePipeline } from '../shellSemantics/standalonePipeline';
import type { ListItemNode, SimpleCommandNode } from '../zshParser/ast';

export function standaloneCommand(item: ListItemNode): SimpleCommandNode | null {
  const command = standalonePipeline(item)?.first;

  return command?.kind === 'simpleCommand' ? command : null;
}
