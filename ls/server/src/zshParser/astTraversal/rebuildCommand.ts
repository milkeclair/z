import type {
  AlwaysClauseNode,
  CaseArmNode,
  CaseCommandNode,
  CommandNode,
  ForCommandNode,
  ForeachCommandNode,
  FunctionDefinitionNode,
  GroupCommandNode,
  IfBranchNode,
  IfCommandNode,
  RedirectNode,
  SelectCommandNode,
  SimpleCommandNode,
  SimpleCommandSemantic,
  UntilCommandNode,
  WhileCommandNode,
} from '../ast';
import type { ChildMapper, NodeRebuilders } from './mapping';

function rebuildSemantic(
  semantic: SimpleCommandSemantic,
  mapChild: ChildMapper,
): SimpleCommandSemantic {
  if (semantic.role === 'source') {
    return {
      ...semantic,
      source: {
        ...semantic.source,
        target: mapChild.optional(semantic.source.target),
      },
    };
  }

  if (semantic.role === 'declaration') {
    return {
      ...semantic,
      declaration: {
        ...semantic.declaration,
        options: mapChild.list(semantic.declaration.options),
        assignments: mapChild.list(semantic.declaration.assignments),
        names: mapChild.list(semantic.declaration.names),
      },
    };
  }

  return semantic;
}

function rebuildSimpleCommand(node: SimpleCommandNode, mapChild: ChildMapper): SimpleCommandNode {
  return {
    ...node,
    semantic: rebuildSemantic(node.semantic, mapChild),
    syntax: {
      precommandModifiers: mapChild.list(node.syntax.precommandModifiers),
      prefixAssignments: mapChild.list(node.syntax.prefixAssignments),
      commandName: mapChild.optional(node.syntax.commandName),
      arguments: mapChild.list(node.syntax.arguments),
      redirects: mapChild.list(node.syntax.redirects),
    },
  };
}

function rebuildFunctionDefinition(
  node: FunctionDefinitionNode,
  mapChild: ChildMapper,
): FunctionDefinitionNode {
  const { header, body, postBodyRedirects } = node.syntax;
  const names = mapChild.list(header.names);
  const mappedHeader =
    header.form === 'functionKeyword'
      ? {
          ...header,
          names,
          options: mapChild.list(header.options),
        }
      : { ...header, names };

  return {
    ...node,
    syntax: {
      header: mappedHeader,
      body: mapChild.node(body),
      postBodyRedirects: mapChild.list(postBodyRedirects),
    },
    leadingDoc: mapChild.optional(node.leadingDoc),
  };
}

function rebuildGroupCommand(node: GroupCommandNode, mapChild: ChildMapper): GroupCommandNode {
  return {
    ...node,
    body: mapChild.node(node.body),
    always: mapChild.optional(node.always),
    outerSyntax: rebuildOuterSyntax(node.outerSyntax, mapChild),
  };
}

function rebuildOuterSyntax<Syntax extends { readonly postBodyRedirects: readonly RedirectNode[] }>(
  syntax: Syntax,
  mapChild: ChildMapper,
): Syntax {
  return { ...syntax, postBodyRedirects: mapChild.list(syntax.postBodyRedirects) };
}

function rebuildIfCommand(node: IfCommandNode, mapChild: ChildMapper): IfCommandNode {
  return {
    ...node,
    branches: mapChild.list(node.branches),
    elseBody: mapChild.optional(node.elseBody),
    outerSyntax: rebuildOuterSyntax(node.outerSyntax, mapChild),
  };
}

function rebuildIteration<Node extends ForCommandNode | SelectCommandNode | ForeachCommandNode>(
  node: Node,
  mapChild: ChildMapper,
): Node {
  return {
    ...node,
    header:
      node.header.form === 'variables'
        ? {
            form: 'variables',
            variables: mapChild.list(node.header.variables),
            words: node.header.words ? mapChild.list(node.header.words) : null,
          }
        : {
            form: 'arithmetic',
            arithmetic: mapChild.node(node.header.arithmetic),
          },
    body: mapChild.node(node.body),
    outerSyntax: rebuildOuterSyntax(node.outerSyntax, mapChild),
  };
}

function rebuildCaseCommand(node: CaseCommandNode, mapChild: ChildMapper): CaseCommandNode {
  return {
    ...node,
    subject: mapChild.optional(node.subject),
    arms: mapChild.list(node.arms),
    outerSyntax: rebuildOuterSyntax(node.outerSyntax, mapChild),
  };
}

function rebuildConditionLoop<Node extends WhileCommandNode | UntilCommandNode>(
  node: Node,
  mapChild: ChildMapper,
): Node {
  return {
    ...node,
    condition: mapChild.node(node.condition),
    body: mapChild.node(node.body),
    outerSyntax: rebuildOuterSyntax(node.outerSyntax, mapChild),
  };
}

type CommandTreeNode = CommandNode | AlwaysClauseNode | IfBranchNode | CaseArmNode;

/** コマンド構文の再構築は走査順や変換済みノードの保管方法に依存しない。 */
export const commandRebuilders: Pick<NodeRebuilders, CommandTreeNode['kind']> = {
  simpleCommand: rebuildSimpleCommand,
  functionDefinition: rebuildFunctionDefinition,
  groupCommand: rebuildGroupCommand,
  subshellCommand: (node, mapChild) => ({
    ...node,
    body: mapChild.node(node.body),
    outerSyntax: rebuildOuterSyntax(node.outerSyntax, mapChild),
  }),
  alwaysClause: (node, mapChild) => ({ ...node, body: mapChild.node(node.body) }),
  ifCommand: rebuildIfCommand,
  ifBranch: (node, mapChild) => ({
    ...node,
    condition: mapChild.node(node.condition),
    body: mapChild.node(node.body),
  }),
  whileCommand: rebuildConditionLoop,
  untilCommand: rebuildConditionLoop,
  forCommand: rebuildIteration,
  selectCommand: rebuildIteration,
  foreachCommand: rebuildIteration,
  repeatCommand: (node, mapChild) => ({
    ...node,
    count: mapChild.optional(node.count),
    body: mapChild.node(node.body),
    outerSyntax: rebuildOuterSyntax(node.outerSyntax, mapChild),
  }),
  caseCommand: rebuildCaseCommand,
  caseArm: (node, mapChild) => ({
    ...node,
    patterns: mapChild.list(node.patterns),
    body: mapChild.node(node.body),
  }),
  opaqueCommand: (node, mapChild) => ({
    ...node,
    outerSyntax: rebuildOuterSyntax(node.outerSyntax, mapChild),
  }),
  unknown: (node) => node,
};
