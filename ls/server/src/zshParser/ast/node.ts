import type { CaseArmNode, CompoundCommandNode, IfBranchNode } from './command/compound';
import type { FunctionDefinitionNode } from './command/function';
import type { AlwaysClauseNode, GroupCommandNode } from './command/group';
import type { OpaqueCommandNode } from './command/opaque';
import type { OptionNode } from './command/option';
import type {
  AssignNode,
  CommandNameNode,
  PrecommandModifierNode,
  SimpleCommandNode,
} from './command/simple';
import type { SubshellCommandNode } from './command/subshell';
import type { EofNode } from './common/eof';
import type { UnknownNode } from './common/unknown';
import type { CommentNode } from './documentation/comment';
import type { DocBlockNode } from './documentation/docBlock';
import type { FileNode } from './file';
import type { HereDocumentNode, RedirectNode } from './redirect';
import type { ListNode } from './sequence/list';
import type { ListItemNode, ListTerminatorNode } from './sequence/listItem';
import type {
  PipelineModifierNode,
  PipelineNode,
  PipelineOperatorNode,
  PipelineTimingNode,
} from './sequence/pipeline';
import type { LogicalOperatorNode, SublistNode } from './sequence/sublist';
import type {
  ArithmeticExpansionNode,
  CommandSubstitutionNode,
  ParameterExpansionNode,
  ProcessSubstitutionNode,
  StringLiteralNode,
  VariableNameNode,
  VariableReferenceNode,
  VariableValueNode,
  WordNode,
} from './word';

export type AstNode =
  | FileNode
  | CompoundCommandNode
  | IfBranchNode
  | CaseArmNode
  | ListNode
  | ListItemNode
  | SublistNode
  | LogicalOperatorNode
  | PipelineNode
  | PipelineOperatorNode
  | PipelineModifierNode
  | PipelineTimingNode
  | ListTerminatorNode
  | SimpleCommandNode
  | FunctionDefinitionNode
  | GroupCommandNode
  | AlwaysClauseNode
  | SubshellCommandNode
  | OpaqueCommandNode
  | PrecommandModifierNode
  | CommandNameNode
  | OptionNode
  | AssignNode
  | VariableNameNode
  | VariableValueNode
  | WordNode
  | ProcessSubstitutionNode
  | StringLiteralNode
  | VariableReferenceNode
  | ParameterExpansionNode
  | CommandSubstitutionNode
  | ArithmeticExpansionNode
  | RedirectNode
  | HereDocumentNode
  | CommentNode
  | DocBlockNode
  | UnknownNode
  | EofNode;

/** 判別可能な構文ノードのkindから、対応する実際の構造を参照する。 */
export type AstNodeByKind = {
  readonly [Kind in AstNode['kind']]: Extract<AstNode, { readonly kind: Kind }>;
};
