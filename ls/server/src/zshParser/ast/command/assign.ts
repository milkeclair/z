import type { AssignmentOperator } from '../../../zshGrammar/assignment';
import type { BaseNode } from '../common/base';
import type { VariableNameNode, VariableValueNode, WordNode } from '../word';

type AssignmentTarget = {
  readonly name: VariableNameNode;
  readonly subscript: WordNode | null;
};

export type AssignNode = BaseNode<'assign'> & {
  readonly target: AssignmentTarget;
  readonly operator: AssignmentOperator;
  readonly value: VariableValueNode | null;
};
