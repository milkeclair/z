import type { FunctionTarget, FunctionTargets } from '../refreshFunctions/target';
import { commandDispatch } from '../shellSemantics/commandDispatch';
import { literalWord } from '../shellSemantics/literalWord';
import type { SimpleCommandSyntax } from '../zshParser/ast';
import { resolveFunction } from './resolve';
import type { LookupLocation } from './scope';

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
