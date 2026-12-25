import { suppliedArguments } from '../../functionResolution/suppliedArguments';
import { literalWord } from '../../shellSemantics/literalWord';
import { namedKey } from '../../shellSemantics/namedKey';
import { takeWhile } from '../../util/collections';
import type { FunctionParameter } from '../../zshHydrator';
import type { SimpleCommandNode, WordNode } from '../../zshParser/ast';
import { containsCursor } from './cursorRange';

type CallSite = {
  readonly command: SimpleCommandNode;
  readonly offset: number;
};

export function argumentAt(words: readonly WordNode[], offset: number): WordNode | null {
  return words.find((word) => containsCursor(word.range, offset)) ?? null;
}

type ActiveArgument = {
  readonly argument: FunctionParameter;
  readonly index: number;
};

function nextParameter(
  parameters: readonly FunctionParameter[],
  supplied: ReturnType<typeof suppliedArguments>,
): number {
  const positional = parameters.findIndex(
    (argument) => argument.kind === 'positional' && argument.position === supplied.positional + 1,
  );

  if (positional >= 0) {
    return positional;
  }

  const rest = parameters.findIndex((argument) => argument.kind === 'rest');

  return rest >= 0
    ? rest
    : parameters.findIndex(
        (argument) => argument.kind === 'named' && !supplied.named.has(argument.name),
      );
}

/** 同じ呼び出しの現在位置と、それまでに与えられた引数から文書化された次の引数を選ぶ。 */
export function activeArgument(
  parameters: readonly FunctionParameter[],
  site: CallSite,
): ActiveArgument | null {
  const { command, offset } = site;

  if (!command.syntax.commandName || offset <= command.syntax.commandName.range.end.offset) {
    return null;
  }

  const current = argumentAt(command.syntax.arguments, offset);
  const key = current
    ? (namedKey(current) ?? (current.quoteKind === 'none' ? literalWord(current) : null))
    : null;
  const named = parameters.findIndex((arg) => arg.kind === 'named' && arg.name === key);

  if (named >= 0) {
    return { argument: parameters[named], index: named };
  }

  const supplied = suppliedArguments(
    takeWhile(
      Iterator.from(command.syntax.arguments),
      (word) => word !== current && word.range.start.offset < offset,
    ),
    parameters,
  );
  const index = nextParameter(parameters, supplied);

  return index < 0 ? null : { argument: parameters[index], index };
}
