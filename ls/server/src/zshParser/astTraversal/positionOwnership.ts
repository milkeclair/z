import type {
  AstNode,
  AstNodeByKind,
  CommandSubstitutionNode,
  CompoundCommandNode,
  DelimiterRanges,
  ProcessSubstitutionNode,
  RedirectNode,
} from '../ast';
import type { SourceRange } from '../source/location';

export type PositionScore = {
  readonly owned: boolean;
  readonly start: number;
  readonly end: number;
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

function mark(range: SourceRange | null, offset: number): PositionScore | null {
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

type Located = { readonly range: SourceRange };

function wholeRange({ range }: Located): PositionScore {
  return { owned: true, start: range.start.offset, end: range.end.offset };
}

function noOwnedRange(): null {
  return null;
}

function delimiterScore(ranges: DelimiterRanges | null, offset: number): PositionScore | null {
  return ranges ? (mark(ranges.open, offset) ?? mark(ranges.close, offset)) : null;
}

function keywordScore(
  node: { readonly keywords: DelimiterRanges },
  offset: number,
): PositionScore | null {
  return delimiterScore(node.keywords, offset);
}

function compoundScore(
  node: Pick<CompoundCommandNode, 'outerSyntax'>,
  offset: number,
): PositionScore | null {
  return keywordScore(node.outerSyntax, offset);
}

type SyntaxKind = AstNode['kind'];
type OwnershipScorers = {
  readonly [Kind in SyntaxKind]: (
    node: AstNodeByKind[Kind],
    offset: number,
  ) => PositionScore | null;
};

/** 各構文が自ら所有する範囲を明示する。未選択の範囲には構文全体の候補を使う。 */
const ownedScores: OwnershipScorers = {
  file: noOwnedRange,
  list: noOwnedRange,
  listItem: noOwnedRange,
  sublist: noOwnedRange,
  pipeline: noOwnedRange,
  simpleCommand: noOwnedRange,
  word: noOwnedRange,
  commandName: noOwnedRange,
  precommandModifier: noOwnedRange,
  option: noOwnedRange,
  assign: noOwnedRange,
  variableValue: noOwnedRange,
  functionDefinition: (node, offset) => delimiterScore(node.syntax.header.parentheses, offset),
  groupCommand: (node, offset) => delimiterScore(node.outerSyntax.braces, offset),
  subshellCommand: (node, offset) => delimiterScore(node.outerSyntax.parentheses, offset),
  alwaysClause: (node, offset) => mark(node.keyword, offset),
  ifBranch: keywordScore,
  ifCommand: compoundScore,
  whileCommand: compoundScore,
  untilCommand: compoundScore,
  forCommand: compoundScore,
  selectCommand: compoundScore,
  foreachCommand: compoundScore,
  repeatCommand: compoundScore,
  caseCommand: compoundScore,
  caseArm: (node, offset) => mark(node.terminator?.range ?? null, offset),
  opaqueCommand: (node, offset) =>
    ownedSpan({
      start: node.outerSyntax.delimiters.open.start.offset,
      end: node.outerSyntax.delimiters.close?.end.offset ?? node.range.end.offset,
      offset,
    }),
  redirect: redirectScore,
  commandSubstitution: substitutionScore,
  processSubstitution: substitutionScore,
  hereDocument: wholeRange,
  comment: wholeRange,
  docBlock: wholeRange,
  eof: wholeRange,
  unknown: wholeRange,
  logicalOperator: wholeRange,
  pipelineOperator: wholeRange,
  pipelineModifier: wholeRange,
  pipelineTiming: wholeRange,
  terminator: wholeRange,
  variableName: wholeRange,
  stringLiteral: wholeRange,
  variableReference: wholeRange,
  parameterExpansion: wholeRange,
  arithmeticExpansion: wholeRange,
};

export function positionScore<Kind extends SyntaxKind>(
  node: AstNodeByKind[Kind] & { readonly kind: Kind },
  offset: number,
): PositionScore {
  return (
    ownedScores[node.kind](node, offset) ?? {
      owned: false,
      start: node.range.start.offset,
      end: node.range.end.offset,
    }
  );
}
