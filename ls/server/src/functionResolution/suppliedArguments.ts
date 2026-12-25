import { namedKey } from '../shellSemantics/namedKey';
import type { FunctionParameter } from '../zshHydrator';
import type { WordNode } from '../zshParser/ast';

type SuppliedArguments = {
  readonly named: ReadonlySet<string>;
  readonly positional: number;
};

/** 契約にある静的な名前付き引数のみを位置引数の数から除く。 */
export function suppliedArguments(
  words: Iterable<WordNode>,
  parameters: readonly FunctionParameter[],
): SuppliedArguments {
  const named = new Set(
    parameters.filter((parameter) => parameter.kind === 'named').map((parameter) => parameter.name),
  );
  const keys = Array.from(words, namedKey);
  const supplied = keys.filter((key): key is string => key !== null && named.has(key));

  return { named: new Set(supplied), positional: keys.length - supplied.length };
}
