import type { BaseNode } from '../common/base';
import type { VariableNameNode } from './variableName';

export type VariableReferenceNode = BaseNode<'variableReference'> & {
  readonly raw: string;
  readonly name: VariableNameNode;
};
