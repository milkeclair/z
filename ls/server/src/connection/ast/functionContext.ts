import { resolveFunction } from '../../functionResolution/resolve';
import type { LookupLocation } from '../../functionResolution/scope';
import type { FunctionTarget, FunctionTargets } from '../../refreshFunctions/target';
import { commandDispatch } from '../../shellSemantics/commandDispatch';
import { literalWord } from '../../shellSemantics/literalWord';
import type { AstNode, FunctionDefinitionNode, SimpleCommandSyntax } from '../../zshParser/ast';
import { callAt } from './callAt';
import type { Cursor } from './cursor';
import { containsCursor } from './cursorRange';
import { lookupLocation } from './lookupLocation';

type DefinitionCursor = Pick<Cursor, 'syntax' | 'offset' | 'program' | 'documentTargets'>;
type FunctionCursor = DefinitionCursor & Pick<Cursor, 'file'>;

function nearestDefinition(path: readonly AstNode[]): FunctionDefinitionNode | undefined {
  return path.findLast(
    (node): node is FunctionDefinitionNode => node.kind === 'functionDefinition',
  );
}

function definitionTargets(
  projectTargets: FunctionTargets,
  cursor: Pick<DefinitionCursor, 'program' | 'documentTargets'>,
): FunctionTargets {
  return cursor.program?.scope.targets ?? cursor.documentTargets ?? projectTargets;
}

function declarationAt(
  projectTargets: FunctionTargets,
  cursor: DefinitionCursor,
): FunctionTarget | null {
  const definition = nearestDefinition(cursor.syntax.path);
  const word = definition?.syntax.header.names.find((name) =>
    containsCursor(name.range, cursor.offset),
  );

  if (!word) {
    return null;
  }

  const name = literalWord(word);

  return name
    ? (definitionTargets(projectTargets, cursor)
        .get(name)
        ?.find((target) => target.nameNode === word) ?? null)
    : null;
}

export function ownerFunction(
  projectTargets: FunctionTargets,
  cursor: DefinitionCursor,
): FunctionTarget | null {
  const definition = nearestDefinition(cursor.syntax.path);

  if (!definition) {
    return null;
  }

  const targets = definitionTargets(projectTargets, cursor);

  for (const word of definition.syntax.header.names) {
    const name = literalWord(word);
    const target = name
      ? targets.get(name)?.find((candidate) => candidate.definition === definition)
      : null;

    if (target) {
      return target;
    }
  }

  return null;
}

type FunctionCall = {
  readonly projectTargets: FunctionTargets;
  readonly syntax: Pick<SimpleCommandSyntax, 'commandName' | 'precommandModifiers'>;
  readonly location: LookupLocation;
};

/** 呼び出しの構文から静的な関数名を求め、現在の検索スコープで定義を探す。 */
export function calledFunction({
  projectTargets,
  syntax,
  location,
}: FunctionCall): FunctionTarget | null {
  if (!syntax.commandName || commandDispatch(syntax.precommandModifiers).mode !== 'default') {
    return null;
  }

  const name = literalWord(syntax.commandName.word);

  return name ? resolveFunction({ projectTargets, name, location }) : null;
}

export function targetAtName(
  projectTargets: FunctionTargets,
  cursor: FunctionCursor,
): FunctionTarget | null {
  const declared = declarationAt(projectTargets, cursor);

  if (declared) {
    return declared;
  }

  const command = callAt(cursor.syntax.path);
  const word = command?.syntax.commandName?.word;

  if (!command || !word || !containsCursor(word.range, cursor.offset)) {
    return null;
  }

  return calledFunction({
    projectTargets,
    syntax: command.syntax,
    location: lookupLocation(cursor),
  });
}
