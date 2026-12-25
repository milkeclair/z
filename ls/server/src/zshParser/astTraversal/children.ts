import { again, done, loop } from '../../util/loop';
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

export type ChildCursor = {
  readonly node: AstNode;
  readonly tail: () => ChildCursor | null;
};

function one(node: AstNode | null | undefined): ChildCursor | null {
  return node ? { node, tail: () => null } : null;
}

function fromArray(nodes: readonly AstNode[], index = 0): ChildCursor | null {
  const node = nodes[index];

  return node ? { node, tail: () => fromArray(nodes, index + 1) } : null;
}

function concat(first: ChildCursor | null, rest: () => ChildCursor | null): ChildCursor | null {
  return first ? { node: first.node, tail: () => concat(first.tail(), rest) } : rest();
}

function many(...groups: readonly (ChildCursor | null)[]): ChildCursor | null {
  return groups.reduceRight<ChildCursor | null>((rest, group) => concat(group, () => rest), null);
}

function pairs<T>(
  items: readonly T[],
  select: (item: T) => readonly [AstNode, AstNode],
  index = 0,
): ChildCursor | null {
  const item = items[index];

  return item ? concat(fromArray(select(item)), () => pairs(items, select, index + 1)) : null;
}

function conditionLoopChildren(node: WhileCommandNode | UntilCommandNode): ChildCursor | null {
  return many(one(node.condition), one(node.body), fromArray(node.postBodyRedirects));
}

function iterationChildren(
  node: ForCommandNode | SelectCommandNode | ForeachCommandNode,
): ChildCursor | null {
  return many(
    node.header.form === 'variables'
      ? many(fromArray(node.header.variables), fromArray(node.header.words ?? []))
      : one(node.header.arithmetic),
    one(node.body),
    fromArray(node.postBodyRedirects),
  );
}

function substitutionChildren(
  node: CommandSubstitutionNode | ProcessSubstitutionNode,
): ChildCursor | null {
  return one(node.body);
}

function noChildren(): null {
  return null;
}

type ChildReaders = {
  readonly [Kind in keyof AstNodeByKind]: (node: AstNodeByKind[Kind]) => ChildCursor | null;
};

/** 構文が所有する子だけを原文の出現順で読み取る。 */
const syntaxReaders: ChildReaders = {
  file: (node) => many(one(node.body), one(node.eof)),
  list: (node) => fromArray(node.items),
  listItem: (node) => many(one(node.sublist), one(node.terminator)),
  sublist: (node) =>
    many(
      one(node.first),
      pairs(node.rest, (item) => [item.operator, item.pipeline]),
    ),
  pipeline: (node) =>
    many(
      one(node.timing),
      one(node.modifier),
      one(node.first),
      pairs(node.rest, (item) => [item.operator, item.command]),
    ),
  simpleCommand: (node) =>
    many(
      fromArray(node.syntax.precommandModifiers),
      fromArray(node.syntax.prefixAssignments),
      one(node.syntax.commandName),
      fromArray(node.syntax.arguments),
      fromArray(node.syntax.redirects),
    ),
  functionDefinition: (node) =>
    many(
      node.syntax.header.form === 'functionKeyword' ? fromArray(node.syntax.header.options) : null,
      fromArray(node.syntax.header.names),
      one(node.syntax.body),
      fromArray(node.syntax.postBodyRedirects),
    ),
  groupCommand: (node) => many(one(node.body), one(node.always), fromArray(node.postBodyRedirects)),
  alwaysClause: (node) => one(node.body),
  subshellCommand: (node) => many(one(node.body), fromArray(node.postBodyRedirects)),
  ifCommand: (node) =>
    many(fromArray(node.branches), one(node.elseBody), fromArray(node.postBodyRedirects)),
  ifBranch: (node) => many(one(node.condition), one(node.body)),
  whileCommand: conditionLoopChildren,
  untilCommand: conditionLoopChildren,
  forCommand: iterationChildren,
  selectCommand: iterationChildren,
  foreachCommand: iterationChildren,
  repeatCommand: (node) => many(one(node.count), one(node.body), fromArray(node.postBodyRedirects)),
  caseCommand: (node) =>
    many(one(node.subject), fromArray(node.arms), fromArray(node.postBodyRedirects)),
  caseArm: (node) => many(fromArray(node.patterns), one(node.body)),
  opaqueCommand: (node) => fromArray(node.postBodyRedirects),
  precommandModifier: (node) => fromArray(node.options),
  commandName: (node) => one(node.word),
  option: (node) => one(node.value),
  assign: (node) => many(one(node.name), one(node.subscript), one(node.value)),
  variableValue: (node) => one(node.value),
  word: (node) => fromArray(node.parts),
  variableReference: (node) => one(node.name),
  commandSubstitution: substitutionChildren,
  processSubstitution: substitutionChildren,
  redirect: (node) => many(one(node.target), one(node.hereDocument)),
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
  file: (node) => fromArray(node.comments),
  functionDefinition: (node) => one(node.leadingDoc),
  docBlock: (node) => fromArray(node.comments),
  simpleCommand: (node) => {
    if (node.semantic.role === 'source') {
      return one(node.semantic.source.target);
    } else if (node.semantic.role === 'declaration') {
      return many(
        fromArray(node.semantic.declaration.options),
        fromArray(node.semantic.declaration.assignments),
        fromArray(node.semantic.declaration.names),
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
  return concat(syntaxChildCursor<Kind>(node), () => relatedReaders[node.kind]?.(node) ?? null);
}

export function someChild(
  cursor: ChildCursor | null,
  predicate: (node: AstNode) => boolean,
): boolean {
  return loop<ChildCursor | null, boolean>(cursor, (current) =>
    !current ? done(false) : predicate(current.node) ? done(true) : again(current.tail()),
  );
}
