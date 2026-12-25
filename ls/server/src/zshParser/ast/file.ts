import type { BaseNode } from './common/base';
import type { EofNode } from './common/eof';
import type { CommentNode } from './documentation/comment';
import type { ListNode } from './sequence/list';

export type FileNode = BaseNode<'file'> & {
  readonly path: string;
  readonly syntax: {
    readonly body: ListNode;
    readonly eof: EofNode;
  };
  readonly comments: readonly CommentNode[];
};
