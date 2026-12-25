import type { AssignNode, AstNode, AstNodeByKind, PipelineNode, RedirectNode } from '../ast';
import type { ChildMapper, NodeRebuilders } from './mapping';
import { commandRebuilders } from './rebuildCommand';

function rebuildPipeline(node: PipelineNode, mapChild: ChildMapper): PipelineNode {
  return {
    ...node,
    timing: node.timing ? mapChild(node.timing) : null,
    modifier: node.modifier ? mapChild(node.modifier) : null,
    first: mapChild(node.first),
    rest: node.rest.map((continuation) => ({
      operator: mapChild(continuation.operator),
      command: mapChild(continuation.command),
    })),
  };
}

function rebuildAssignment(node: AssignNode, mapChild: ChildMapper): AssignNode {
  return {
    ...node,
    name: mapChild(node.name),
    subscript: node.subscript ? mapChild(node.subscript) : null,
    value: node.value ? mapChild(node.value) : null,
  };
}

function rebuildRedirect(node: RedirectNode, mapChild: ChildMapper): RedirectNode {
  return {
    ...node,
    target: node.target ? mapChild(node.target) : null,
    hereDocument: node.hereDocument ? mapChild(node.hereDocument) : null,
  };
}

function unchanged<Node extends AstNode>(node: Node): Node {
  return node;
}

/** ノード種別と再構築結果の型を対応付け、追加した構文の処理漏れを型検査する。 */
const rebuilders: NodeRebuilders = {
  ...commandRebuilders,
  file: (node, mapChild) => ({
    ...node,
    body: mapChild(node.body),
    eof: mapChild(node.eof),
    comments: node.comments.map((comment) => mapChild(comment)),
  }),
  list: (node, mapChild) => ({ ...node, items: node.items.map((item) => mapChild(item)) }),
  listItem: (node, mapChild) => ({
    ...node,
    sublist: mapChild(node.sublist),
    terminator: node.terminator ? mapChild(node.terminator) : null,
  }),
  sublist: (node, mapChild) => ({
    ...node,
    first: mapChild(node.first),
    rest: node.rest.map((continuation) => ({
      operator: mapChild(continuation.operator),
      pipeline: mapChild(continuation.pipeline),
    })),
  }),
  pipeline: rebuildPipeline,
  precommandModifier: (node, mapChild) => ({
    ...node,
    options: node.options.map((option) => mapChild(option)),
  }),
  commandName: (node, mapChild) => ({ ...node, word: mapChild(node.word) }),
  option: (node, mapChild) => ({ ...node, value: node.value ? mapChild(node.value) : null }),
  assign: rebuildAssignment,
  variableValue: (node, mapChild) => ({ ...node, value: mapChild(node.value) }),
  word: (node, mapChild) => ({ ...node, parts: node.parts.map((part) => mapChild(part)) }),
  variableReference: (node, mapChild) => ({ ...node, name: mapChild(node.name) }),
  commandSubstitution: (node, mapChild) => ({
    ...node,
    body: node.body ? mapChild(node.body) : null,
  }),
  processSubstitution: (node, mapChild) => ({
    ...node,
    body: node.body ? mapChild(node.body) : null,
  }),
  redirect: rebuildRedirect,
  docBlock: (node, mapChild) => ({
    ...node,
    comments: node.comments.map((comment) => mapChild(comment)),
  }),
  hereDocument: unchanged,
  comment: unchanged,
  eof: unchanged,
  logicalOperator: unchanged,
  pipelineOperator: unchanged,
  pipelineModifier: unchanged,
  pipelineTiming: unchanged,
  terminator: unchanged,
  variableName: unchanged,
  stringLiteral: unchanged,
  parameterExpansion: unchanged,
  arithmeticExpansion: unchanged,
};

export function rebuildNode<Kind extends keyof AstNodeByKind>(
  node: AstNodeByKind[Kind] & { readonly kind: Kind },
  mapChild: ChildMapper,
): AstNodeByKind[Kind] {
  return rebuilders[node.kind](node, mapChild);
}
