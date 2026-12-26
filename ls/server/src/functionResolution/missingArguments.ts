import type { FunctionParameter } from '../zshHydrator/contracts';
import type { suppliedArguments } from './suppliedArguments';

type MissingArguments = {
  readonly positional: readonly number[];
  readonly named: readonly string[];
};

/** 宣言された順序を保ち、必須の位置番号と名前の不足だけを判定する。 */
export function missingArguments(
  parameters: readonly FunctionParameter[],
  supplied: ReturnType<typeof suppliedArguments>,
): MissingArguments {
  const positional: number[] = [];
  const named: string[] = [];

  for (const parameter of parameters) {
    if (parameter.optional) {
      continue;
    }

    if (parameter.kind === 'positional' && parameter.position > supplied.positional) {
      positional.push(parameter.position);
    } else if (parameter.kind === 'named' && !supplied.named.has(parameter.name)) {
      named.push(parameter.name);
    }
  }

  return { positional, named };
}
