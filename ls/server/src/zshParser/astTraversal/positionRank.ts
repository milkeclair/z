import type {
  AstNode,
  CommandSubstitutionNode,
  ProcessSubstitutionNode,
  RedirectNode,
} from '../ast';

type PositionScore = {
  readonly owned: boolean;
  readonly start: number;
  readonly end: number;
};

export type PositionRank = {
  readonly score: PositionScore;
  readonly depth: number;
};

function ownedSpan({
  start,
  end,
  offset,
}: {
  readonly start: number;
  readonly end: number;
  readonly offset: number;
}): PositionScore | null {
  return start <= offset && offset < end ? { owned: true, start, end } : null;
}

function mark(range: AstNode['range'] | null, offset: number): PositionScore | null {
  return range ? ownedSpan({ start: range.start.offset, end: range.end.offset, offset }) : null;
}

function redirectScore(node: RedirectNode, offset: number): PositionScore | null {
  const headerEnd = node.target?.range.end.offset ?? node.range.start.offset + node.operator.length;

  return (
    ownedSpan({ start: node.range.start.offset, end: headerEnd, offset }) ??
    (node.hereDocument
      ? ownedSpan({
          start: node.hereDocument.range.start.offset,
          end: node.hereDocument.close?.end.offset ?? node.hereDocument.range.end.offset,
          offset,
        })
      : null)
  );
}

function substitutionScore(
  node: CommandSubstitutionNode | ProcessSubstitutionNode,
  offset: number,
): PositionScore | null {
  const isBacktick = node.raw.startsWith('`');
  const opening = ownedSpan({
    start: node.range.start.offset,
    end: node.range.start.offset + (isBacktick ? 1 : 2),
    offset,
  });
  const isClosed = node.raw.endsWith(isBacktick ? '`' : ')');

  return (
    opening ??
    (isClosed
      ? ownedSpan({ start: node.range.end.offset - 1, end: node.range.end.offset, offset })
      : null)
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
        ownedSpan({
          start: node.delimiters.open.start.offset,
          end: node.delimiters.close?.end.offset ?? node.range.end.offset,
          offset,
        }) ?? fallback
      );
    case 'redirect':
      return redirectScore(node, offset) ?? fallback;
    case 'commandSubstitution':
    case 'processSubstitution':
      return substitutionScore(node, offset) ?? fallback;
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

/** 同じ物理範囲を共有する所有辺では、親の構文としての優先度を引き継ぐ。 */
function rankPosition({
  node,
  offset,
  parent,
}: {
  readonly node: AstNode;
  readonly offset: number;
  readonly parent?: PositionRank;
}): PositionRank {
  const score = positionScore(node, offset);
  const inherited =
    !score.owned &&
    parent?.score.owned &&
    score.start === parent.score.start &&
    score.end === parent.score.end;

  return {
    depth: parent ? parent.depth + 1 : 0,
    score: inherited ? { ...score, owned: true } : score,
  };
}

export const PositionRanking = { rank: rankPosition, better: betterPosition };
