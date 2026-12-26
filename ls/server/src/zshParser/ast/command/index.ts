import type { UnknownNode } from '../common/unknown';
import type { CompoundCommandNode } from './compound';
import type { FunctionDefinitionNode } from './function';
import type { GroupCommandNode } from './group';
import type { OpaqueCommandNode } from './opaque';
import type { SimpleCommandNode } from './simple';
import type { SubshellCommandNode } from './subshell';

export type CommandNode =
  | CompoundCommandNode
  | SimpleCommandNode
  | FunctionDefinitionNode
  | GroupCommandNode
  | SubshellCommandNode
  | OpaqueCommandNode
  | UnknownNode;
