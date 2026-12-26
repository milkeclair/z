import type { BaseNode } from '../common/base';
import type { ListNode } from '../sequence/list';

export type CommandSubstitutionNode = BaseNode<'commandSubstitution'> & {
  readonly raw: string;
  readonly body: ListNode | null;
};
