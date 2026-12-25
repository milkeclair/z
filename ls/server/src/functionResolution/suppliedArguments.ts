import { namedKey } from '../shellSemantics/namedKey';
import type { FunctionParameter } from '../zshHydrator/contracts';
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
  const supplied = new Set<string>();
  const positional = Iterator.from(words).reduce((count, word) => {
    const key = namedKey(word);

    if (key !== null && named.has(key)) {
      supplied.add(key);

      return count;
    }

    return count + 1;
  }, 0);

  return { named: supplied, positional };
}
