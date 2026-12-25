import type { BaseNode } from '../common/base';

export type ArithmeticExpansionNode = BaseNode<'arithmeticExpansion'> & {
  readonly raw: string;
};
