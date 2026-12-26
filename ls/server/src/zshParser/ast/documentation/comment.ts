import type { BaseNode } from '../common/base';

export type CommentNode = BaseNode<'comment'> & {
  readonly text: string;
};
