import type { BaseNode } from '../common/base';
import type { ListNode } from '../sequence/list';

export type ProcessSubstitutionNode = BaseNode<'processSubstitution'> & {
  readonly raw: string;
  readonly direction: 'input' | 'output' | 'file';
  readonly body: ListNode | null;
};
