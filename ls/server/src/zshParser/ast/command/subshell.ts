import type { BaseNode } from '../base';
import type { DelimiterRanges } from '../delimiterRanges';
import type { ListNode } from '../list';
import type { RedirectNode } from '../redirect';

export type SubshellCommandNode = BaseNode<'subshellCommand'> & {
  readonly parentheses: DelimiterRanges;
  readonly body: ListNode;
  readonly postBodyRedirects: readonly RedirectNode[];
};
