import type { BaseNode } from '../common/base';

export type StringLiteralNode = BaseNode<'stringLiteral'> & {
  readonly value: string;
};
