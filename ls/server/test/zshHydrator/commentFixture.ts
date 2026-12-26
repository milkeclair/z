export function commentContaining<Comment extends { readonly text: string }>(
  comments: readonly Comment[],
  fragment: string,
): Comment | undefined {
  return comments.find((comment) => comment.text.includes(fragment));
}
