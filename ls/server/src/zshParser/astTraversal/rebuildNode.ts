import type { AssignNode, AstNode, AstNodeByKind, PipelineNode, RedirectNode } from '../ast';
import type { ChildMapper, NodeRebuilders } from './mapping';
import { commandRebuilders } from './rebuildCommand';

function rebuildPipeline(node: PipelineNode, mapChild: ChildMapper): PipelineNode {
  return {
    ...node,
    prefix: node.prefix
      ? {
          timing: mapChild.optional(node.prefix.timing),
          modifier: mapChild.optional(node.prefix.modifier),
        }
      : null,
    first: mapChild.node(node.first),
    rest: node.rest.map((continuation) => ({
      operator: mapChild.node(continuation.operator),
      command: mapChild.node(continuation.command),
    })),
  };
}

function rebuildAssignment(node: AssignNode, mapChild: ChildMapper): AssignNode {
  return {
    ...node,
    target: {
      name: mapChild.node(node.target.name),
      subscript: mapChild.optional(node.target.subscript),
    },
    value: mapChild.optional(node.value),
  };
}

function rebuildRedirect(node: RedirectNode, mapChild: ChildMapper): RedirectNode {
  return {
    ...node,
    target: mapChild.optional(node.target),
    hereDocument: mapChild.optional(node.hereDocument),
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
    syntax: {
      body: mapChild.node(node.syntax.body),
      eof: mapChild.node(node.syntax.eof),
    },
    comments: mapChild.list(node.comments),
  }),
  list: (node, mapChild) => ({ ...node, items: mapChild.list(node.items) }),
  listItem: (node, mapChild) => ({
    ...node,
    sublist: mapChild.node(node.sublist),
    terminator: mapChild.optional(node.terminator),
  }),
  sublist: (node, mapChild) => ({
    ...node,
    first: mapChild.node(node.first),
    rest: node.rest.map((continuation) => ({
      operator: mapChild.node(continuation.operator),
      pipeline: mapChild.node(continuation.pipeline),
    })),
  }),
  pipeline: rebuildPipeline,
  precommandModifier: (node, mapChild) => ({
    ...node,
    options: mapChild.list(node.options),
  }),
  commandName: (node, mapChild) => ({ ...node, word: mapChild.node(node.word) }),
  option: (node, mapChild) => ({ ...node, value: mapChild.optional(node.value) }),
  assign: rebuildAssignment,
  variableValue: (node, mapChild) => ({ ...node, value: mapChild.node(node.value) }),
  word: (node, mapChild) => ({ ...node, parts: mapChild.list(node.parts) }),
  variableReference: (node, mapChild) => ({ ...node, name: mapChild.node(node.name) }),
  commandSubstitution: (node, mapChild) => ({
    ...node,
    body: mapChild.optional(node.body),
  }),
  processSubstitution: (node, mapChild) => ({
    ...node,
    body: mapChild.optional(node.body),
  }),
  redirect: rebuildRedirect,
  docBlock: (node, mapChild) => ({
    ...node,
    comments: mapChild.list(node.comments),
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
