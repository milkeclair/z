import { again, done, loop } from '../../util/loop';
import { lowerBound } from '../../util/search';
import type { AstNode, CommentNode, DocBlockNode, FileNode, FunctionDefinitionNode } from '../ast';
import type { SourceRange } from '../source/location';
import type { ChildCursor } from './childCursor';
import { findAll } from './findAll';
import { PositionChildren } from './positionChildren';
import { type PositionRank, PositionRanking } from './positionRank';

type DocContext = {
  readonly docBlock: DocBlockNode;
  readonly target: FunctionDefinitionNode;
};

export type QueryContext = {
  readonly locate: (this: QueryContext, offset: number) => AstLocation | null;
  readonly file: FileNode;
  readonly documentationByOffset: ReadonlyMap<number, DocContext>;
  readonly positions: ReturnType<typeof PositionChildren.index>;
};

export function createQueryContext(
  file: FileNode,
  definitions?: readonly FunctionDefinitionNode[],
): QueryContext {
  const documentationByOffset = new Map<number, DocContext>();

  if (file.comments.length > 0) {
    for (const target of definitions ?? findAll(file, 'functionDefinition')) {
      const docBlock = target.leadingDoc;

      if (!docBlock) {
        continue;
      }

      const context: DocContext = { docBlock, target };

      for (const comment of docBlock.comments) {
        documentationByOffset.set(comment.range.start.offset, context);
      }
    }
  }

  return {
    locate,
    file,
    documentationByOffset,
    positions: PositionChildren.index(file),
  };
}

function commentAt(comments: readonly CommentNode[], offset: number): CommentNode | null {
  if (!Number.isSafeInteger(offset)) {
    return null;
  }

  const index = lowerBound(comments.length, (index) => comments[index].range.end.offset <= offset);
  const comment = comments[index];

  return comment && comment.range.start.offset <= offset ? comment : null;
}

type AstLocation =
  | {
      readonly kind: 'syntax';
      readonly node: AstNode;
      readonly path: readonly AstNode[];
    }
  | {
      readonly kind: 'comment';
      readonly node: CommentNode;
      readonly docBlock: DocBlockNode | null;
      readonly target: FunctionDefinitionNode | null;
    };

type PositionFrame = {
  readonly node: AstNode;
  readonly parent: PositionFrame | null;
  readonly rank: PositionRank;
};

function contains(range: SourceRange, offset: number): boolean {
  return range.start.offset <= offset && offset < range.end.offset;
}

type PendingChildren = {
  readonly parent: PositionFrame;
  children: ChildCursor | null;
};

/** 位置の順位と祖先の履歴は保持し、未訪問の兄弟列だけを走査の局所状態で進める。 */
function closestSyntaxFrame(query: QueryContext, offset: number): PositionFrame {
  const { file, positions } = query;
  const root: PositionFrame = {
    node: file,
    parent: null,
    rank: PositionRanking.rank({ node: file, offset }),
  };
  const pending: PendingChildren[] = [
    { parent: root, children: PositionChildren.at({ index: positions, node: file, offset }) },
  ];

  return loop(root, (best) => {
    const frontier = pending[pending.length - 1];

    if (!frontier) {
      return done(best);
    }

    const candidate = frontier.children;

    if (!candidate) {
      pending.pop();

      return again(best);
    }

    frontier.children = candidate.tail();

    if (!contains(candidate.node.range, offset)) {
      return again(best);
    }

    const child: PositionFrame = {
      node: candidate.node,
      parent: frontier.parent,
      rank: PositionRanking.rank({ node: candidate.node, offset, parent: frontier.parent.rank }),
    };
    const children = PositionChildren.at({ index: positions, node: child.node, offset });

    if (children) {
      pending.push({ parent: child, children });
    }

    return again(PositionRanking.better(child.rank, best.rank) ? child : best);
  });
}

function syntaxPath(frame: PositionFrame): readonly AstNode[] {
  const path: AstNode[] = [];

  loop<PositionFrame | null, null>(frame, (ancestor) => {
    if (!ancestor) {
      return done(null);
    }

    path.push(ancestor.node);

    return again(ancestor.parent);
  });

  return path.reverse();
}

function locate(this: QueryContext, offset: number): AstLocation | null {
  const file = this.file;

  if (!Number.isSafeInteger(offset)) {
    return null;
  }

  if (offset < file.range.start.offset || offset > file.range.end.offset) {
    return null;
  }

  if (offset === file.syntax.eof.range.start.offset) {
    return { kind: 'syntax', node: file.syntax.eof, path: [file, file.syntax.eof] };
  }

  const comment = commentAt(file.comments, offset);

  if (comment) {
    const context = this.documentationByOffset.get(comment.range.start.offset);

    return {
      kind: 'comment',
      node: comment,
      docBlock: context?.docBlock ?? null,
      target: context?.target ?? null,
    };
  }

  if (!contains(file.range, offset)) {
    return null;
  }

  const frame = closestSyntaxFrame(this, offset);

  return { kind: 'syntax', node: frame.node, path: syntaxPath(frame) };
}
