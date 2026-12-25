import type { BaseNode } from '../common/base';
import type { VariableNameNode } from './variableName';

export type VariableReferenceNode = BaseNode<'variableReference'> & {
  readonly sigil: '$';
  readonly name: VariableNameNode;
};
