import type { SourceRange } from '../../source/location';
import type { BaseNode } from '../common/base';
import type { DelimiterRanges } from '../common/delimiterRanges';
import type { UnknownNode } from '../common/unknown';
import type { RedirectNode } from '../redirect';
import type { ListNode } from '../sequence/list';

export type GroupCommandNode = BaseNode<'groupCommand'> & {
  readonly outerSyntax: {
    readonly braces: DelimiterRanges;
    readonly postBodyRedirects: readonly RedirectNode[];
  };
  readonly body: ListNode;
  readonly always: AlwaysClauseNode | null;
};

export type AlwaysClauseNode = BaseNode<'alwaysClause'> & {
  readonly keyword: SourceRange;
  readonly body: GroupCommandNode | UnknownNode;
};
