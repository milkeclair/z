import type {
  AstNode,
  AstNodeByKind,
  CommandSubstitutionNode,
  ForCommandNode,
  ForeachCommandNode,
  ProcessSubstitutionNode,
  SelectCommandNode,
  UntilCommandNode,
  WhileCommandNode,
} from '../ast';
import { type ChildCursor, childCursor } from './childCursor';

/** リスト・パイプラインの続きは演算子と次の構文を順番に読む。 */
function continuationPairs<T>(
  items: readonly T[],
  select: (item: T) => readonly [AstNode, AstNode],
): ChildCursor | null {
  return pairCursor({ items, select }, 0);
}

function pairCursor<T>(
  input: {
    readonly items: readonly T[];
    readonly select: (item: T) => readonly [AstNode, AstNode];
  },
  index: number,
): ChildCursor | null {
  const item = input.items[index];

  if (!item) {
    return null;
  }

  const [operator, continuation] = input.select(item);

  return {
    node: operator,
    tail: () => ({
      node: continuation,
      tail: () => pairCursor(input, index + 1),
    }),
  };
}

function conditionLoopChildren(node: WhileCommandNode | UntilCommandNode): ChildCursor | null {
  return childCursor(node.condition, node.body, node.outerSyntax.postBodyRedirects);
}

function iterationChildren(
  node: ForCommandNode | SelectCommandNode | ForeachCommandNode,
): ChildCursor | null {
  return childCursor(
    node.header.form === 'variables'
      ? childCursor(node.header.variables, node.header.words ?? [])
      : node.header.arithmetic,
    node.body,
    node.outerSyntax.postBodyRedirects,
  );
}

function substitutionChildren(
  node: CommandSubstitutionNode | ProcessSubstitutionNode,
): ChildCursor | null {
  return childCursor(node.body);
}

function noChildren(): null {
  return null;
}

type ChildReaders = {
  readonly [Kind in keyof AstNodeByKind]: (node: AstNodeByKind[Kind]) => ChildCursor | null;
};

/** 構文が所有する子だけを原文の出現順で読み取る。 */
const syntaxReaders: ChildReaders = {
  file: (node) => childCursor(node.syntax.body, node.syntax.eof),
  list: (node) => childCursor(node.items),
  listItem: (node) => childCursor(node.sublist, node.terminator),
  sublist: (node) =>
    childCursor(
      node.first,
      continuationPairs(node.rest, (item) => [item.operator, item.pipeline]),
    ),
  pipeline: (node) =>
    childCursor(
      node.prefix?.timing,
      node.prefix?.modifier,
      node.first,
      continuationPairs(node.rest, (item) => [item.operator, item.command]),
    ),
  simpleCommand: (node) =>
    childCursor(
      node.syntax.precommandModifiers,
      node.syntax.prefixAssignments,
      node.syntax.commandName,
      node.syntax.arguments,
      node.syntax.redirects,
    ),
  functionDefinition: (node) =>
    childCursor(
      node.syntax.header.form === 'functionKeyword' ? node.syntax.header.options : null,
      node.syntax.header.names,
      node.syntax.body,
      node.syntax.postBodyRedirects,
    ),
  groupCommand: (node) => childCursor(node.body, node.always, node.outerSyntax.postBodyRedirects),
  alwaysClause: (node) => childCursor(node.body),
  subshellCommand: (node) => childCursor(node.body, node.outerSyntax.postBodyRedirects),
  ifCommand: (node) =>
    childCursor(node.branches, node.elseBody, node.outerSyntax.postBodyRedirects),
  ifBranch: (node) => childCursor(node.condition, node.body),
  whileCommand: conditionLoopChildren,
  untilCommand: conditionLoopChildren,
  forCommand: iterationChildren,
  selectCommand: iterationChildren,
  foreachCommand: iterationChildren,
  repeatCommand: (node) => childCursor(node.count, node.body, node.outerSyntax.postBodyRedirects),
  caseCommand: (node) => childCursor(node.subject, node.arms, node.outerSyntax.postBodyRedirects),
  caseArm: (node) => childCursor(node.patterns, node.body),
  opaqueCommand: (node) => childCursor(node.outerSyntax.postBodyRedirects),
  precommandModifier: (node) => childCursor(node.options),
  commandName: (node) => childCursor(node.word),
  option: (node) => childCursor(node.value),
  assign: (node) => childCursor(node.target.name, node.target.subscript, node.value),
  variableValue: (node) => childCursor(node.value),
  word: (node) => childCursor(node.parts),
  variableReference: (node) => childCursor(node.name),
  commandSubstitution: substitutionChildren,
  processSubstitution: substitutionChildren,
  redirect: (node) => childCursor(node.target, node.hereDocument),
  hereDocument: noChildren,
  docBlock: noChildren,
  comment: noChildren,
  eof: noChildren,
  unknown: noChildren,
  logicalOperator: noChildren,
  pipelineOperator: noChildren,
  pipelineModifier: noChildren,
  pipelineTiming: noChildren,
  terminator: noChildren,
  variableName: noChildren,
  stringLiteral: noChildren,
  parameterExpansion: noChildren,
  arithmeticExpansion: noChildren,
};

/** コメントと意味情報の参照は構文辺と別に提供する。 */
const relatedReaders: Partial<ChildReaders> = {
  file: (node) => childCursor(node.comments),
  functionDefinition: (node) => childCursor(node.leadingDoc),
  docBlock: (node) => childCursor(node.comments),
  simpleCommand: (node) => {
    if (node.semantic.role === 'source') {
      return childCursor(node.semantic.source.target);
    } else if (node.semantic.role === 'declaration') {
      return childCursor(
        node.semantic.declaration.options,
        node.semantic.declaration.assignments,
        node.semantic.declaration.names,
      );
    } else {
      return null;
    }
  },
};

export function syntaxChildCursor<Kind extends keyof AstNodeByKind>(
  node: AstNodeByKind[Kind] & { readonly kind: Kind },
): ChildCursor | null {
  return syntaxReaders[node.kind](node);
}

export function relatedChildCursor<Kind extends keyof AstNodeByKind>(
  node: AstNodeByKind[Kind] & { readonly kind: Kind },
): ChildCursor | null {
  const syntax = syntaxChildCursor<Kind>(node);
  const readRelated = relatedReaders[node.kind];

  return readRelated ? childCursor(syntax, () => readRelated(node)) : syntax;
}
