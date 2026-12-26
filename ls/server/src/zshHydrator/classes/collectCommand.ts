import { literalWord } from '../../shellSemantics/literalWord';
import type { FunctionDefinitionNode, SimpleCommandNode } from '../../zshParser/ast';
import { applyRejectedDirective } from './applyRejectedDirective';
import type { Capture, ClassDirective, CollectCommandInput, State } from './capture';
import { capturedMethod } from './capturedMethod';
import { declareAttribute } from './declareAttribute';
import { declareInstance } from './declareInstance';
import { declareMethod } from './declareMethod';
import { finishDefinition } from './finishDefinition';
import { isClassIdentifier } from './isClassIdentifier';
import { isMethodEnd } from './isMethodEnd';
import { withCapture } from './withCapture';
import { withMember } from './withMember';

const CLASS_COMMANDS: ReadonlySet<string> = new Set([
  'z.cls.draw',
  'z.cls.attr',
  'z.cls.method',
  'z.cls.method.defined',
  'z.cls.drew',
  'z.cls.abort',
  'z.cls.new',
]);

/** 引数を実行せず、通常の構文から静的な宣言を1つ読む。 */
function readClassDirective({
  command,
  depth,
  scope,
  isStandalone,
}: {
  readonly command: SimpleCommandNode;
  readonly depth: number;
  readonly scope: FunctionDefinitionNode | undefined;
  readonly isStandalone: boolean;
}): ClassDirective | null {
  const external = command.syntax.precommandModifiers.some(
    (modifier) => modifier.type === 'builtin' || modifier.type === 'command',
  );

  if (external) {
    return null;
  }

  const name = command.syntax.commandName && literalWord(command.syntax.commandName.word);

  if (!name || !CLASS_COMMANDS.has(name)) {
    return null;
  }

  return {
    command,
    name,
    args: command.syntax.arguments.map((word) => literalWord(word)),
    scope,
    position: { depth, standalone: isStandalone },
  };
}

/** メソッド開始時と同じ構文の深さにある終了マークだけを処理する。 */
function applyMethodDirective({
  directive,
  capture,
  collection,
}: {
  readonly directive: ClassDirective;
  readonly capture: Extract<Capture, { kind: 'method' }>;
  readonly collection: State;
}): State {
  return isMethodEnd(directive, capture.depth)
    ? withMember({
        collection,
        scope: directive.scope,
        definition: capture.definition,
        member: capturedMethod({ capture, end: directive.command.range, isClosed: true }),
      })
    : collection;
}

/** 定義中のクラスに、メンバー登録または公開の状態遷移を適用する。 */
function applyDefinitionDirective({
  directive,
  capture,
  collection,
}: {
  readonly directive: ClassDirective;
  readonly capture: Extract<Capture, { kind: 'definition' }>;
  readonly collection: State;
}): State {
  switch (directive.name) {
    case 'z.cls.attr':
      return declareAttribute({ directive, definition: capture.definition, collection });
    case 'z.cls.method':
      return declareMethod({ directive, capture, collection });
    case 'z.cls.drew':
      return directive.args.length === 0
        ? finishDefinition({
            collection,
            scope: directive.scope,
            capture,
            end: directive.command.range,
            status: capture.definition.failed ? 'aborted' : 'published',
          })
        : collection;
    case 'z.cls.abort':
      return finishDefinition({
        collection,
        scope: directive.scope,
        capture,
        end: directive.command.range,
        status: 'aborted',
      });
    default:
      return collection;
  }
}

/** 現在の構文スコープの収集状態に応じて宣言を処理する。 */
export function collectCommand({
  command,
  depth,
  scope,
  isStandalone,
  collection,
}: CollectCommandInput): State {
  const directive = readClassDirective({ command, depth, scope, isStandalone });

  if (!directive) {
    return collection;
  }

  const capture = collection.captures.get(scope);

  if (capture?.kind === 'rejected') {
    return applyRejectedDirective({ directive, capture, collection });
  }

  if (directive.name === 'z.cls.new') {
    return declareInstance({ directive, capture, collection });
  }

  if (capture?.kind === 'method') {
    return applyMethodDirective({ directive, capture, collection });
  }

  if (directive.name === 'z.cls.draw') {
    if (
      directive.args.length === 1 &&
      isClassIdentifier(directive.args[0]) &&
      !capture &&
      !collection.published.get(scope)?.has(directive.args[0])
    ) {
      return withCapture({
        collection,
        scope,
        capture: {
          kind: 'definition',
          definition: { node: command, name: directive.args[0], members: [], failed: false },
        },
      });
    }

    return withCapture({
      collection,
      scope,
      capture: { kind: 'rejected', outer: capture, methodDepth: null },
    });
  }

  return capture ? applyDefinitionDirective({ directive, capture, collection }) : collection;
}
