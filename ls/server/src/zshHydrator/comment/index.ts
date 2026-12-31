import { horizontalWhitespaceEnd } from '../../util/horizontalWhitespaceEnd';
import type { CommentNode } from '../../zshParser/ast';

const DefaultNamespaces = ['zls'];

/** コメント記号と先頭の水平空白を除き、元の文字位置も保持する。 */
export function commentPayload(
  comment: CommentNode,
  options?: { readonly directiveNamespaces?: readonly string[] },
): {
  readonly namespace: string | null;
  readonly text: string;
  readonly start: number;
} {
  const start = horizontalWhitespaceEnd(comment.text, comment.text.startsWith('#') ? 1 : 0);

  const text = comment.text.slice(start);
  const names = options?.directiveNamespaces ?? DefaultNamespaces;
  const namespace = names.find((name) => text.startsWith(`${name}:`)) || null;

  return { text, start, namespace };
}
