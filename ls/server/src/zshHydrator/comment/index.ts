import { horizontalWhitespaceEnd } from '../../util/horizontalWhitespaceEnd';
import type { CommentNode } from '../../zshParser/ast';

/** コメント記号と先頭の水平空白を除き、元の文字位置も保持する。 */
export function commentPayload(comment: CommentNode): {
  readonly text: string;
  readonly start: number;
} {
  const start = horizontalWhitespaceEnd(comment.text, comment.text.startsWith('#') ? 1 : 0);

  return { text: comment.text.slice(start), start };
}
