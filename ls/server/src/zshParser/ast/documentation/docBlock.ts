import type { SourceRange } from '../../source/location';
import type { BaseNode } from '../common/base';
import type { CommentNode } from './comment';

export type DocBlockNode = BaseNode<'docBlock'> & {
  readonly comments: readonly CommentNode[];
  readonly targetRange: SourceRange;
};
