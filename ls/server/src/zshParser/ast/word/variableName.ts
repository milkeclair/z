import type { BaseNode } from '../common/base';

export type VariableNameNode = BaseNode<'variableName'> & {
  readonly value: string;
};
