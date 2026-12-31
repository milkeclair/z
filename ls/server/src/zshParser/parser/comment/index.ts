import type { CommentNode } from '../../ast';
import type { Token } from '../../lexer';

export type CommentContext = {
  readonly comments: readonly CommentNode[];
  readonly byOffset: ReadonlyMap<number, CommentNode>;
};

/** 以前の原文順と追加したコメントの原文順を維持して一度の走査で統合する。 */
function mergePositionOrder(
  existing: readonly CommentNode[],
  additions: readonly CommentNode[],
): readonly CommentNode[] {
  const ordered: CommentNode[] = [];
  const positions = { existing: 0, additions: 0 };

  while (positions.existing < existing.length && positions.additions < additions.length) {
    const left = existing[positions.existing];
    const right = additions[positions.additions];

    if (left.range.start.offset < right.range.start.offset) {
      ordered.push(left);
      positions.existing += 1;
    } else {
      ordered.push(right);
      positions.additions += 1;
    }
  }

  while (positions.existing < existing.length) {
    ordered.push(existing[positions.existing]);
    positions.existing += 1;
  }

  while (positions.additions < additions.length) {
    ordered.push(additions[positions.additions]);
    positions.additions += 1;
  }

  return ordered;
}

/** 既知のコメントは同じノードを保持し、追加分がある場合だけ索引を更新する。 */
export function createCommentContext(
  input: Iterable<Token | CommentNode>,
  previous: CommentContext = { comments: [], byOffset: new Map() },
): CommentContext {
  const additions = new Map<number, CommentNode>();

  for (const comment of input) {
    if (comment.kind !== 'comment') {
      continue;
    }

    const offset = comment.range.start.offset;

    if (!previous.byOffset.has(offset)) {
      additions.set(offset, 'text' in comment ? comment : createCommentNode(comment));
    }
  }

  if (additions.size === 0) {
    return previous;
  }

  const added = [...additions.values()].toSorted(
    (left, right) => left.range.start.offset - right.range.start.offset,
  );

  if (previous.byOffset.size === 0) {
    return { comments: added, byOffset: additions };
  }

  const byOffset = new Map(previous.byOffset);

  for (const [offset, comment] of additions) {
    byOffset.set(offset, comment);
  }

  return {
    comments: mergePositionOrder(previous.comments, added),
    byOffset,
  };
}

function createCommentNode(token: Token): CommentNode {
  return { kind: 'comment', range: token.range, text: token.value };
}
