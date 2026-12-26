import type { BaseNode } from '../common/base';
import type { ListItemNode } from './listItem';

export type ListNode = BaseNode<'list'> & {
  readonly items: readonly ListItemNode[];
};
