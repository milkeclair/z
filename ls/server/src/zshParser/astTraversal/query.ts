import { again, done, loop } from '../../util/loop';
import { lowerBound } from '../../util/search';
import { pushStack, type Stack } from '../../util/stack';
import type {
  AstNode,
  CommandSubstitutionNode,
  CommentNode,
  DocBlockNode,
  FileNode,
  FunctionDefinitionNode,
  ProcessSubstitutionNode,
  RedirectNode,
} from '../ast';
import type { SourceRange } from '../source/location';
import type { ChildCursor } from './children';
import { findAll } from './findAll';
import { PositionChildren } from './positionChildren';

type DocContext = {
  readonly docBlock: DocBlockNode;
  readonly target: FunctionDefinitionNode;
};

export type QueryContext = {
  readonly file: FileNode;
  readonly documentationByOffset: ReadonlyMap<number, DocContext>;
  readonly positions: ReturnType<typeof PositionChildren.index>;
};

export function createQueryContext(
  file: FileNode,
  definitions?: readonly FunctionDefinitionNode[],
): QueryContext {
  const entries =
    file.comments.length === 0
      ? []
      : (definitions ?? findAll(file, 'functionDefinition')).flatMap((target) => {
          const docBlock = target.leadingDoc;

          if (!docBlock) {
            return [];
          }

          const context: DocContext = { docBlock, target };

          return docBlock.comments.map((comment): readonly [number, DocContext] => [
            comment.range.start.offset,
            context,
          ]);
        });

  return {
    file,
    documentationByOffset: new Map(entries),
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

type PositionScore = {
  readonly owned: boolean;
  readonly start: number;
  readonly end: number;
};

type PositionRank = {
  readonly score: PositionScore;
  readonly depth: number;
};

type PositionFrame = {
  readonly node: AstNode;
  readonly children: ChildCursor | null;
  readonly parent: PositionFrame | null;
  readonly rank: PositionRank;
};

function contains(range: SourceRange, offset: number): boolean {
  return range.start.offset <= offset && offset < range.end.offset;
}

function ownedSpan(start: number, end: number, offset: number): PositionScore | null {
  return start <= offset && offset < end ? { owned: true, start, end } : null;
}

function mark(range: AstNode['range'] | null, offset: number): PositionScore | null {
  return range ? ownedSpan(range.start.offset, range.end.offset, offset) : null;
}

function redirectPositionScore(
  node: RedirectNode,
  offset: number,
  fallback: PositionScore,
): PositionScore {
  const headerEnd = node.target?.range.end.offset ?? node.range.start.offset + node.operator.length;

  return (
    ownedSpan(node.range.start.offset, headerEnd, offset) ??
    (node.hereDocument
      ? ownedSpan(
          node.hereDocument.range.start.offset,
          node.hereDocument.close?.end.offset ?? node.hereDocument.range.end.offset,
          offset,
        )
      : null) ??
    fallback
  );
}

function substitutionPositionScore(
  node: CommandSubstitutionNode | ProcessSubstitutionNode,
  offset: number,
  fallback: PositionScore,
): PositionScore {
  const backtick = node.raw.charCodeAt(0) === 96;
  const opening = ownedSpan(
    node.range.start.offset,
    node.range.start.offset + (backtick ? 1 : 2),
    offset,
  );
  const closed = node.raw.endsWith(backtick ? String.fromCharCode(96) : ')');

  return (
    opening ??
    (closed ? ownedSpan(node.range.end.offset - 1, node.range.end.offset, offset) : null) ??
    fallback
  );
}

function positionScore(node: AstNode, offset: number): PositionScore {
  const fallback: PositionScore = {
    owned: false,
    start: node.range.start.offset,
    end: node.range.end.offset,
  };

  switch (node.kind) {
    case 'file':
    case 'list':
    case 'listItem':
    case 'sublist':
    case 'pipeline':
    case 'simpleCommand':
    case 'word':
    case 'commandName':
    case 'precommandModifier':
    case 'option':
    case 'assign':
    case 'variableValue':
      return fallback;
    case 'functionDefinition':
      return (
        mark(node.syntax.header.parentheses?.open ?? null, offset) ??
        mark(node.syntax.header.parentheses?.close ?? null, offset) ??
        fallback
      );
    case 'groupCommand':
      return mark(node.braces.open, offset) ?? mark(node.braces.close, offset) ?? fallback;
    case 'subshellCommand':
      return (
        mark(node.parentheses.open, offset) ?? mark(node.parentheses.close, offset) ?? fallback
      );
    case 'alwaysClause':
      return mark(node.keyword, offset) ?? fallback;
    case 'ifBranch':
      return mark(node.keyword, offset) ?? mark(node.thenKeyword, offset) ?? fallback;
    case 'ifCommand':
    case 'whileCommand':
    case 'untilCommand':
    case 'forCommand':
    case 'selectCommand':
    case 'foreachCommand':
    case 'repeatCommand':
    case 'caseCommand':
      return mark(node.keywords.open, offset) ?? mark(node.keywords.close, offset) ?? fallback;
    case 'caseArm':
      return mark(node.terminator?.range ?? null, offset) ?? fallback;
    case 'opaqueCommand':
      return (
        ownedSpan(
          node.delimiters.open.start.offset,
          node.delimiters.close?.end.offset ?? node.range.end.offset,
          offset,
        ) ?? fallback
      );
    case 'redirect':
      return redirectPositionScore(node, offset, fallback);
    case 'commandSubstitution':
    case 'processSubstitution':
      return substitutionPositionScore(node, offset, fallback);
    case 'hereDocument':
    case 'comment':
    case 'docBlock':
    case 'eof':
    case 'unknown':
    case 'logicalOperator':
    case 'pipelineOperator':
    case 'pipelineModifier':
    case 'pipelineTiming':
    case 'terminator':
    case 'variableName':
    case 'stringLiteral':
    case 'variableReference':
    case 'parameterExpansion':
    case 'arithmeticExpansion':
      return { ...fallback, owned: true };
  }

  const exhaustive: never = node;

  return exhaustive;
}

function betterPosition(candidate: PositionRank, best: PositionRank): boolean {
  if (candidate.score.owned !== best.score.owned) {
    return candidate.score.owned;
  }

  if (!candidate.score.owned && candidate.score.start !== best.score.start) {
    return candidate.score.start > best.score.start;
  }

  const width = candidate.score.end - candidate.score.start;
  const previousWidth = best.score.end - best.score.start;

  return width < previousWidth || (width === previousWidth && candidate.depth > best.depth);
}

function childPositionFrame({
  parent,
  node,
  offset,
  children,
}: {
  readonly parent: PositionFrame;
  readonly node: AstNode;
  readonly offset: number;
  readonly children: ChildCursor | null;
}): PositionFrame {
  const score = positionScore(node, offset);
  const inherited =
    !score.owned &&
    parent.rank.score.owned &&
    score.start === parent.rank.score.start &&
    score.end === parent.rank.score.end;
  const child: PositionFrame = {
    node: node,
    children,
    parent,
    rank: {
      depth: parent.rank.depth + 1,
      score: inherited ? { ...score, owned: true } : score,
    },
  };

  return child;
}

function closestSyntaxFrame(query: QueryContext, offset: number): PositionFrame {
  const { file, positions } = query;
  const first: PositionFrame = {
    node: file,
    children: PositionChildren.at({ index: positions, node: file, offset }),
    parent: null,
    rank: { depth: 0, score: positionScore(file, offset) },
  };
  const initial: {
    readonly stack: Stack<PositionFrame> | null;
    readonly best: PositionFrame;
  } = {
    stack: pushStack(first),
    best: first,
  };
  const best = loop<typeof initial, PositionFrame>(initial, (progress) => {
    const stack = progress.stack;

    if (!stack) {
      return done(progress.best);
    }

    const parent = stack.value;
    const candidate = parent.children;

    if (!candidate) {
      return again({ ...progress, stack: stack.next });
    }

    const advanced = { ...parent, children: candidate.tail() };
    const remaining = pushStack(advanced, stack.next);

    if (!contains(candidate.node.range, offset)) {
      return again({ ...progress, stack: remaining });
    }

    const child = childPositionFrame({
      parent,
      node: candidate.node,
      offset,
      children: PositionChildren.at({ index: positions, node: candidate.node, offset }),
    });

    return again({
      stack: pushStack(child, remaining),
      best: betterPosition(child.rank, progress.best.rank) ? child : progress.best,
    });
  });

  return best;
}

function* ancestors(frame: PositionFrame | null): Generator<AstNode> {
  while (frame) {
    yield frame.node;
    frame = frame.parent;
  }
}

function syntaxPath(frame: PositionFrame): readonly AstNode[] {
  return Array.from(ancestors(frame)).toReversed();
}

export function locate(query: QueryContext, offset: number): AstLocation | null {
  const file = query.file;

  if (!Number.isSafeInteger(offset)) {
    return null;
  }

  if (offset < file.range.start.offset || offset > file.range.end.offset) {
    return null;
  }

  if (offset === file.eof.range.start.offset) {
    return { kind: 'syntax', node: file.eof, path: [file, file.eof] };
  }

  const comment = commentAt(file.comments, offset);

  if (comment) {
    const context = query.documentationByOffset.get(comment.range.start.offset);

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

  const frame = closestSyntaxFrame(query, offset);

  return { kind: 'syntax', node: frame.node, path: syntaxPath(frame) };
}
