import { again, done, loop } from '../../util/loop';
import { pushStack, type Stack, stackValues } from '../../util/stack';
import type { FunctionParameter } from '../../zshHydrator/contracts';
import type {
  AstKind,
  AstNode,
  FunctionDefinitionNode,
  SimpleCommandNode,
  SublistNode,
} from '../../zshParser/ast';
import { foldAst, type NodeVisit } from '../../zshParser/astTraversal/fold';
import { aliasSource } from './aliasSource';
import { argumentByName } from './argumentByName';

type AliasQuery = {
  readonly body: FunctionDefinitionNode['syntax']['body'];
  readonly parameters: readonly FunctionParameter[];
  readonly path: readonly AstNode[];
  readonly offset: number;
  readonly name: string;
};

type SublistFrame = {
  readonly node: SublistNode;
  readonly depth: number;
};

type SublistPath = Stack<SublistFrame> | null;

type AliasProgress = {
  readonly argument: FunctionParameter | null;
  readonly sublists: SublistPath;
};

/** REPLYの直前のコマンドを探すために必要なsublistだけを保持する。 */
function sublistsAt(previous: SublistPath, { node, depth }: NodeVisit): SublistPath {
  const ancestors =
    previous && previous.value.depth >= depth
      ? loop<SublistPath, SublistPath>(previous, (current) =>
          current && current.value.depth >= depth ? again(current.next) : done(current),
        )
      : previous;

  return node.kind === 'sublist' ? pushStack({ node, depth }, ancestors) : ancestors;
}

type AliasContext = Pick<AliasQuery, 'parameters' | 'offset' | 'name'>;

function commandArgument({
  previous,
  command,
  context,
  sublists,
}: {
  readonly previous: FunctionParameter | null;
  readonly command: SimpleCommandNode;
  readonly context: AliasContext;
  readonly sublists: SublistPath;
}): FunctionParameter | null {
  const declaration = command.semantic.role === 'declaration' ? command.semantic.declaration : null;

  if (declaration?.names.some((variable) => variable.value === context.name)) {
    return null;
  }

  const assignments =
    declaration?.assignments ??
    (command.syntax.commandName ? [] : command.syntax.prefixAssignments);
  const assignment = assignments.findLast(
    (candidate) =>
      candidate.target.name.value === context.name && candidate.range.start.offset < context.offset,
  );

  if (!assignment) {
    return previous;
  }

  const sublist = Iterator.from(stackValues(sublists)).find(
    (frame) => frame.node.range.start.offset <= command.range.start.offset,
  )?.node;
  const name = aliasSource({ assignment, command, sublist });

  return argumentByName(context.parameters, name);
}

function establishesScope(kind: AstKind): boolean {
  return (
    kind === 'list' ||
    kind === 'subshellCommand' ||
    kind === 'commandSubstitution' ||
    kind === 'processSubstitution'
  );
}

/** 対象の変数がカーソルに到達するまでの代入を、同じ構文スコープの中で追跡する。 */
export function findAliasArgument({
  body,
  path,
  offset,
  name,
  parameters,
}: AliasQuery): FunctionParameter | null {
  const allowed = new Set(path);
  const context = { offset, name, parameters };

  return foldAst<AliasProgress>(body, {
    initial: { argument: null, sublists: null },
    reduce: (previous, visit) => {
      const { node } = visit;
      const sublists = sublistsAt(previous.sublists, visit);
      const progress =
        sublists === previous.sublists ? previous : { argument: previous.argument, sublists };

      if (
        node.range.start.offset >= offset ||
        node.kind === 'functionDefinition' ||
        (establishesScope(node.kind) && !allowed.has(node))
      ) {
        return { accumulator: progress, control: 'skip' };
      }

      if (node.kind !== 'simpleCommand') {
        return { accumulator: progress };
      }

      const argument = commandArgument({
        previous: progress.argument,
        command: node,
        context,
        sublists,
      });

      return { accumulator: argument === progress.argument ? progress : { sublists, argument } };
    },
  }).argument;
}
