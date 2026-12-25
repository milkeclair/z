import { again, done, loop } from '../../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../../util/stack';
import type { DocBlockNode } from '../../../ast';
import type { Token } from '../../../lexer';
import type { SourceRange } from '../../../source/location';
import { rangeFromTokens } from '../../../source/rangeFromTokens';
import type { CommentContext } from '../../comment';

type CommentSearchResult = {
  readonly comment: Token;
  readonly index: number;
};

export function createLeadingDocBlock({
  tokens,
  context,
  targetIndex,
  targetRange,
}: {
  readonly tokens: readonly Token[];
  readonly context: CommentContext;
  readonly targetIndex: number;
  readonly targetRange: SourceRange;
}): DocBlockNode | null {
  const comments = collectLeadingCommentTokens({
    tokens,
    index: targetIndex - 1,
  });

  if (comments.length === 0) {
    return null;
  } else {
    return {
      kind: 'docBlock',
      range: rangeFromTokens(comments),
      comments: comments.map((token) => {
        const comment = context.byOffset.get(token.range.start.offset);

        if (!comment) {
          throw new Error('Comment context is missing a token');
        }

        return comment;
      }),
      targetRange,
    };
  }
}

function collectLeadingCommentTokens({
  tokens,
  index,
}: {
  readonly tokens: readonly Token[];
  readonly index: number;
}): readonly Token[] {
  const initial: { readonly index: number; readonly comments: Stack<Token> | null } = {
    index,
    comments: null,
  };

  return loop<typeof initial, readonly Token[]>(initial, (current) => {
    if (current.index < 0) {
      return done(Array.from(stackValues(current.comments)));
    }

    const beforeLine = findPreviousNewline({ tokens, index: current.index });
    const beforeComment =
      beforeLine !== null ? findPreviousComment({ tokens, index: beforeLine - 1 }) : null;

    return beforeComment
      ? again({
          index: beforeComment.index - 1,
          comments: pushStack(beforeComment.comment, current.comments),
        })
      : done(Array.from(stackValues(current.comments)));
  });
}

function findPreviousNewline({
  tokens,
  index,
}: {
  readonly tokens: readonly Token[];
  readonly index: number;
}): number | null {
  const cursor = skipBackwardTrivia(tokens, index);

  return tokens[cursor]?.kind === 'newline' ? cursor : null;
}

function skipBackwardTrivia(tokens: readonly Token[], index: number): number {
  return loop(index, (cursor) =>
    tokens[cursor]?.kind === 'whitespace' || tokens[cursor]?.kind === 'continuation'
      ? again(cursor - 1)
      : done(cursor),
  );
}

function findPreviousComment({
  tokens,
  index,
}: {
  readonly tokens: readonly Token[];
  readonly index: number;
}): CommentSearchResult | null {
  const cursor = skipBackwardTrivia(tokens, index);
  const token = tokens[cursor];

  if (token?.kind === 'comment' && hasOnlyTriviaBeforeCommentOnLine(tokens, cursor - 1)) {
    return {
      comment: token,
      index: cursor,
    };
  } else {
    return null;
  }
}

function hasOnlyTriviaBeforeCommentOnLine(tokens: readonly Token[], index: number): boolean {
  const cursor = skipBackwardTrivia(tokens, index);

  return !tokens[cursor] || tokens[cursor].kind === 'newline';
}
