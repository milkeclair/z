import type { BaseNode } from '../common/base';
import type { VariableNameNode, VariableValueNode, WordNode } from '../word';

type AssignmentTarget = {
  readonly name: VariableNameNode;
  readonly subscript: WordNode | null;
};

export type AssignNode = BaseNode<'assign'> & {
  readonly target: AssignmentTarget;
  readonly operator: '=' | '+=';
  readonly value: VariableValueNode | null;
};
