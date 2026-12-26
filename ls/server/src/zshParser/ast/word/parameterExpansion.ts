import type { BaseNode } from '../common/base';

export type ParameterExpansionNode = BaseNode<'parameterExpansion'> & {
  readonly raw: string;
};
