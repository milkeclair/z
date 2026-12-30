import { standalonePipeline } from '../../shellSemantics/standalonePipeline';
import { again, done, loop } from '../../util/loop';
import { pushStack, type Stack } from '../../util/stack';
import type {
  FileNode,
  FunctionDefinitionNode,
  ListItemNode,
  SimpleCommandNode,
} from '../../zshParser/ast';
import { foldAst, type NodeVisit } from '../../zshParser/astTraversal/fold';
import type { HydrationOptions } from '../directive';
import type { Capture, State } from './capture';
import { collectCommand } from './collectCommand';
import { finishDefinition } from './finishDefinition';
import { methodReceivers } from './method';
import type { ClassInformation } from './types';

type FunctionScope = {
  readonly node: FunctionDefinitionNode;
  readonly depth: number;
};

type CollectionProgress = {
  readonly collected: State;
  readonly functionScopes: Stack<FunctionScope> | null;
  readonly standaloneCommand: SimpleCommandNode | null;
};

function standaloneCommand(item: ListItemNode): SimpleCommandNode | null {
  const pipeline = standalonePipeline(item);
  const command = pipeline?.first;

  return pipeline &&
    !pipeline.prefix?.timing &&
    command?.kind === 'simpleCommand' &&
    command.syntax.precommandModifiers.length === 0
    ? command
    : null;
}

/** 構文スコープを進め、1ノード分の収集状態と探索制御を返す。 */
function collectNode(
  previous: CollectionProgress,
  { node, depth }: NodeVisit,
): { accumulator: CollectionProgress; control?: 'skip' } {
  const active = loop<Stack<FunctionScope> | null, Stack<FunctionScope> | null>(
    previous.functionScopes,
    (scopes) => (scopes && scopes.value.depth >= depth ? again(scopes.next) : done(scopes)),
  );
  const rejected = previous.collected.captures.get(active?.value.node)?.kind === 'rejected';

  if (
    rejected &&
    (node.kind === 'functionDefinition' ||
      node.kind === 'commandSubstitution' ||
      node.kind === 'processSubstitution' ||
      node.kind === 'subshellCommand')
  ) {
    return {
      accumulator: { ...previous, functionScopes: active },
      control: 'skip',
    };
  }

  const functionScopes =
    node.kind === 'functionDefinition' ? pushStack({ node, depth }, active) : active;
  const standalone =
    node.kind === 'listItem' ? standaloneCommand(node) : previous.standaloneCommand;

  if (node.kind !== 'simpleCommand') {
    return { accumulator: { ...previous, functionScopes, standaloneCommand: standalone } };
  }

  const collected =
    'hydration' in node
      ? {
          ...previous.collected,
          information: previous.collected.information.set(node.range.start.offset, null),
        }
      : previous.collected;

  return {
    accumulator: {
      collected: collectCommand({
        command: node,
        depth,
        scope: functionScopes?.value.node,
        isStandalone: standalone === node,
        collection: collected,
      }),
      functionScopes,
      standaloneCommand: standalone,
    },
  };
}

/** 終端のない定義を、それぞれの所有スコープの末尾で確定する。 */
function finishOpenDefinitions(ast: Pick<FileNode, 'range'>, collected: State): State {
  return [...collected.captures].reduce((collection, [scope, capture]) => {
    const active = loop<
      Capture | undefined,
      Extract<Capture, { kind: 'definition' | 'method' }> | undefined
    >(capture, (current) => (current?.kind === 'rejected' ? again(current.outer) : done(current)));

    if (!active) {
      return collection;
    }

    const end = scope?.range.end ?? ast.range.end;

    return finishDefinition({
      collection,
      scope,
      capture: active,
      end: { start: end, end },
      status: 'incomplete',
    });
  }, collected);
}

/** 通常の関数スコープごとに独立して、構文上のコマンドからクラス宣言を解釈する。 */
export function collectClassInformation({
  ast,
  source,
  options,
}: {
  readonly ast: FileNode;
  readonly source: string;
  readonly options: HydrationOptions;
}): ReadonlyMap<number, ClassInformation | null> {
  const initial: CollectionProgress = {
    collected: {
      captures: new Map(),
      information: new Map(),
      published: new Map(),
      receiverAccess: methodReceivers({ comments: ast.comments, source, options }),
    },
    functionScopes: null,
    standaloneCommand: null,
  };
  const progress = foldAst(ast, { initial, reduce: collectNode });

  return finishOpenDefinitions(ast, progress.collected).information;
}
