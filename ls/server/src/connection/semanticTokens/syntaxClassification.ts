import { readDecimal } from '../../zshGrammar/decimal';
import type { AstNode } from '../../zshParser/ast';
import { priorities } from './priorities';
import type { Classified } from './types';

/** ASTの意味に従って論理範囲を分類する。物理位置や描画制限には依存しない。 */
export function classifySyntax(node: AstNode): readonly Classified[] {
  if (node.kind === 'word') {
    const number = readDecimal(node.raw) === node.raw.length;

    if (node.quoteKind !== 'none') {
      return [{ range: node.range, type: 'string', priority: priorities.word }];
    }

    const type = number ? 'number' : 'parameter';

    return [{ range: node.range, type, priority: priorities.word }];
  }

  if (node.kind === 'commandName') {
    return [{ range: node.range, type: 'function', priority: priorities.function }];
  }

  if (node.kind === 'functionDefinition') {
    return node.syntax.header.names.map((name) => ({
      range: name.range,
      type: 'function',
      priority: priorities.function,
    }));
  }

  if (
    node.kind === 'variableReference' ||
    node.kind === 'parameterExpansion' ||
    node.kind === 'variableName'
  ) {
    return [{ range: node.range, type: 'variable', priority: priorities.variable }];
  }

  if (
    node.kind === 'precommandModifier' ||
    node.kind === 'pipelineModifier' ||
    node.kind === 'pipelineTiming'
  ) {
    return [{ range: node.range, type: 'keyword', priority: priorities.keyword }];
  }

  const single = 'keyword' in node ? node.keyword : null;
  const opening = 'keywords' in node ? node.keywords.open : single;
  const closing = 'keywords' in node ? node.keywords.close : null;
  const then = 'thenKeyword' in node ? node.thenKeyword : null;

  return [opening, closing, then].flatMap((range) =>
    range ? [{ range, type: 'keyword', priority: priorities.keyword }] : [],
  );
}
