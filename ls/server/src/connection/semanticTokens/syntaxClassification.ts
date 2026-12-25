import { readDecimal } from '../../zshGrammar/decimal';
import type {
  AstNode,
  AstNodeByKind,
  CompoundCommandNode,
  FunctionDefinitionNode,
  IfBranchNode,
  WordNode,
} from '../../zshParser/ast';
import type { SourceRange } from '../../zshParser/source/location';
import { priorities } from './priorities';
import type { Classified } from './types';

type Located = { readonly range: SourceRange };

function classifyWord(node: Pick<WordNode, 'range' | 'raw' | 'quoteKind'>): readonly Classified[] {
  if (node.quoteKind !== 'none') {
    return [{ range: node.range, type: 'string', priority: priorities.word }];
  }

  const number = readDecimal(node.raw) === node.raw.length;
  const type = number ? 'number' : 'parameter';

  return [{ range: node.range, type, priority: priorities.word }];
}

function classifyFunctionNames(
  node: Pick<FunctionDefinitionNode, 'syntax'>,
): readonly Classified[] {
  return node.syntax.header.names.map((name) => ({
    range: name.range,
    type: 'function',
    priority: priorities.function,
  }));
}

function keywordSpans(ranges: readonly (SourceRange | null)[]): readonly Classified[] {
  return ranges.flatMap((range) =>
    range ? [{ range, type: 'keyword', priority: priorities.keyword }] : [],
  );
}

function compoundKeywords(node: Pick<CompoundCommandNode, 'keywords'>): readonly Classified[] {
  return keywordSpans([node.keywords.open, node.keywords.close]);
}

function branchKeywords(
  node: Pick<IfBranchNode, 'keyword' | 'thenKeyword'>,
): readonly Classified[] {
  return keywordSpans([node.keyword, node.thenKeyword]);
}

function variableSpan({ range }: Located): readonly Classified[] {
  return [{ range, type: 'variable', priority: priorities.variable }];
}

function keywordSpan({ range }: Located): readonly Classified[] {
  return [{ range, type: 'keyword', priority: priorities.keyword }];
}

type SyntaxKind = AstNode['kind'];
type SyntaxClassifiers = {
  readonly [Kind in SyntaxKind]?: (node: AstNodeByKind[Kind]) => readonly Classified[];
};

/** 構文種別ごとに分類対象の範囲を明示する。それ以外の構文には分類を付加しない。 */
const classifiers: SyntaxClassifiers = {
  word: classifyWord,
  commandName: ({ range }) => [{ range, type: 'function', priority: priorities.function }],
  functionDefinition: classifyFunctionNames,
  variableReference: variableSpan,
  parameterExpansion: variableSpan,
  variableName: variableSpan,
  precommandModifier: keywordSpan,
  pipelineModifier: keywordSpan,
  pipelineTiming: keywordSpan,
  ifCommand: compoundKeywords,
  whileCommand: compoundKeywords,
  untilCommand: compoundKeywords,
  forCommand: compoundKeywords,
  selectCommand: compoundKeywords,
  foreachCommand: compoundKeywords,
  repeatCommand: compoundKeywords,
  caseCommand: compoundKeywords,
  ifBranch: branchKeywords,
  alwaysClause: ({ keyword }) => keywordSpans([keyword]),
};

/** ASTの意味に従って論理範囲を分類する。物理位置や描画制限には依存しない。 */
export function classifySyntax<Kind extends SyntaxKind>(
  node: AstNodeByKind[Kind] & { readonly kind: Kind },
): readonly Classified[] {
  return classifiers[node.kind]?.(node) ?? [];
}
