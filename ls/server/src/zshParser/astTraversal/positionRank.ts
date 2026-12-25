import type { AstNode } from '../ast';
import { type PositionScore, positionScore } from './positionOwnership';

export type PositionRank = {
  readonly score: PositionScore;
  readonly depth: number;
};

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
