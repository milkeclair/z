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
        target: semantic.source.target ? mapChild(semantic.source.target) : null,
      },
    };
  }
  if (semantic.role === 'declaration') {
    return {
      ...semantic,
      declaration: {
        ...semantic.declaration,
        options: semantic.declaration.options.map((option) => mapChild(option)),
        assignments: semantic.declaration.assignments.map((assignment) => mapChild(assignment)),
        names: semantic.declaration.names.map((variable) => mapChild(variable)),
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
      precommandModifiers: node.syntax.precommandModifiers.map((modifier) => mapChild(modifier)),
      prefixAssignments: node.syntax.prefixAssignments.map((assignment) => mapChild(assignment)),
      commandName: node.syntax.commandName ? mapChild(node.syntax.commandName) : null,
      arguments: node.syntax.arguments.map((word) => mapChild(word)),
      redirects: node.syntax.redirects.map((redirect) => mapChild(redirect)),
    },
  };
}

function rebuildFunctionDefinition(
  node: FunctionDefinitionNode,
  mapChild: ChildMapper,
): FunctionDefinitionNode {
  const { header, body, postBodyRedirects } = node.syntax;
  const names = header.names.map((word) => mapChild(word));
  const mappedHeader =
    header.form === 'functionKeyword'
      ? {
          ...header,
          names,
          options: header.options.map((option) => mapChild(option)),
        }
      : { ...header, names };

  return {
    ...node,
    syntax: {
      header: mappedHeader,
      body: mapChild(body),
      postBodyRedirects: postBodyRedirects.map((redirect) => mapChild(redirect)),
    },
    leadingDoc: node.leadingDoc ? mapChild(node.leadingDoc) : null,
  };
}

function rebuildGroupCommand(node: GroupCommandNode, mapChild: ChildMapper): GroupCommandNode {
  return {
    ...node,
    body: mapChild(node.body),
    always: node.always ? mapChild(node.always) : null,
    postBodyRedirects: node.postBodyRedirects.map((redirect) => mapChild(redirect)),
  };
}

function rebuildIfCommand(node: IfCommandNode, mapChild: ChildMapper): IfCommandNode {
  return {
    ...node,
    branches: node.branches.map((branch) => mapChild(branch)),
    elseBody: node.elseBody ? mapChild(node.elseBody) : null,
    postBodyRedirects: node.postBodyRedirects.map((redirect) => mapChild(redirect)),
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
            variables: node.header.variables.map((word) => mapChild(word)),
            words: node.header.words?.map((word) => mapChild(word)) ?? null,
          }
        : {
            form: 'arithmetic',
            arithmetic: mapChild(node.header.arithmetic),
          },
    body: mapChild(node.body),
    postBodyRedirects: node.postBodyRedirects.map((redirect) => mapChild(redirect)),
  };
}

function rebuildCaseCommand(node: CaseCommandNode, mapChild: ChildMapper): CaseCommandNode {
  return {
    ...node,
    subject: node.subject ? mapChild(node.subject) : null,
    arms: node.arms.map((arm) => mapChild(arm)),
    postBodyRedirects: node.postBodyRedirects.map((redirect) => mapChild(redirect)),
  };
}

function rebuildConditionLoop<Node extends WhileCommandNode | UntilCommandNode>(
  node: Node,
  mapChild: ChildMapper,
): Node {
  return {
    ...node,
    condition: mapChild(node.condition),
    body: mapChild(node.body),
    postBodyRedirects: node.postBodyRedirects.map((redirect) => mapChild(redirect)),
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
    body: mapChild(node.body),
    postBodyRedirects: node.postBodyRedirects.map((redirect) => mapChild(redirect)),
  }),
  alwaysClause: (node, mapChild) => ({ ...node, body: mapChild(node.body) }),
  ifCommand: rebuildIfCommand,
  ifBranch: (node, mapChild) => ({
    ...node,
    condition: mapChild(node.condition),
    body: mapChild(node.body),
  }),
  whileCommand: rebuildConditionLoop,
  untilCommand: rebuildConditionLoop,
  forCommand: rebuildIteration,
  selectCommand: rebuildIteration,
  foreachCommand: rebuildIteration,
  repeatCommand: (node, mapChild) => ({
    ...node,
    count: node.count ? mapChild(node.count) : null,
    body: mapChild(node.body),
    postBodyRedirects: node.postBodyRedirects.map((redirect) => mapChild(redirect)),
  }),
  caseCommand: rebuildCaseCommand,
  caseArm: (node, mapChild) => ({
    ...node,
    patterns: node.patterns.map((word) => mapChild(word)),
    body: mapChild(node.body),
  }),
  opaqueCommand: (node, mapChild) => ({
    ...node,
    postBodyRedirects: node.postBodyRedirects.map((redirect) => mapChild(redirect)),
  }),
  unknown: (node) => node,
};
