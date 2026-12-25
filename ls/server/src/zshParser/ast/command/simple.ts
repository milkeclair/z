import type { BaseNode } from '../common/base';
import type { RedirectNode } from '../redirect';
import type { WordNode } from '../word';
import type { AssignNode } from './assign';
import type { PrecommandModifierNode } from './modifier';
import type { CommandNameNode } from './name';
import type { SimpleCommandSemantic } from './semantic';

export type SimpleCommandSyntax = {
  readonly precommandModifiers: readonly PrecommandModifierNode[];
  readonly prefixAssignments: readonly AssignNode[];
  readonly commandName: CommandNameNode | null;
  readonly arguments: readonly WordNode[];
  readonly redirects: readonly RedirectNode[];
};

/** 構文木として所有する子と、そこから導出した意味情報を区別する。 */
export type SimpleCommandNode = BaseNode<'simpleCommand'> & {
  readonly syntax: SimpleCommandSyntax;
  readonly semantic: SimpleCommandSemantic;
};

export type { AssignNode } from './assign';
export type { PrecommandModifierNode, PrecommandModifierType } from './modifier';
export type { CommandNameNode } from './name';
export type {
  DeclarationInfo,
  DeclarationKind,
  DeclarationSyntaxMode,
  SimpleCommandSemantic,
  SourceInfo,
} from './semantic';
