import type { BaseNode } from '../common/base';
import type { DelimiterRanges } from '../common/delimiterRanges';
import type { RedirectNode } from '../redirect';
import type { ListNode } from '../sequence/list';

export type SubshellCommandNode = BaseNode<'subshellCommand'> & {
  readonly outerSyntax: {
    readonly parentheses: DelimiterRanges;
    readonly postBodyRedirects: readonly RedirectNode[];
  };
  readonly body: ListNode;
};
