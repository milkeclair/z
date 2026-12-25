import type { SourceRange } from '../../source/location';
import type { BaseNode } from '../base';
import type { DelimiterRanges } from '../delimiterRanges';
import type { ListNode } from '../list';
import type { RedirectNode } from '../redirect';
import type { UnknownNode } from '../unknown';

export type GroupCommandNode = BaseNode<'groupCommand'> & {
  readonly braces: DelimiterRanges;
  readonly body: ListNode;
  readonly always: AlwaysClauseNode | null;
  readonly postBodyRedirects: readonly RedirectNode[];
};

export type AlwaysClauseNode = BaseNode<'alwaysClause'> & {
  readonly keyword: SourceRange;
  readonly body: GroupCommandNode | UnknownNode;
};
