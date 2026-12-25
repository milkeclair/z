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

/** ASTに含まれる構文ノードの判別子。 */
export type AstKind = AstNode['kind'];

type NodeKindMap = {
  readonly [Kind in AstKind]: Extract<AstNode, { readonly kind: Kind }>;
};

/** 構文ノードのkindから、対応する構造を参照する。 */
export type AstNodeOf<Kind extends AstKind> = NodeKindMap[Kind];
