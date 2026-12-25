import type { BaseNode } from '../common/base';
import type { DelimiterRanges } from '../common/delimiterRanges';
import type { RedirectNode } from '../redirect';
import type { ListNode } from '../sequence/list';

export type SubshellCommandNode = BaseNode<'subshellCommand'> & {
  readonly parentheses: DelimiterRanges;
  readonly body: ListNode;
  readonly postBodyRedirects: readonly RedirectNode[];
};
