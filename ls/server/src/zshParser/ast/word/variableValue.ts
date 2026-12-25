import type { BaseNode } from '../common/base';
import type { WordNode } from './word';

export type VariableValueNode = BaseNode<'variableValue'> & {
  readonly value: WordNode;
};
