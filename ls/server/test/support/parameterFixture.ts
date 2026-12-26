import type { FunctionParameter } from '../../src/zshHydrator/contracts';

type ParameterIdentity =
  | { readonly kind: 'positional'; readonly position: number }
  | { readonly kind: 'named'; readonly name: string }
  | { readonly kind: 'rest'; readonly name: '@' | '*' };

type ParameterInput = ParameterIdentity &
  Partial<Pick<FunctionParameter, 'optional' | 'description' | 'code'>>;

/** 説明やcode型を必要としない引数契約にも、必須・説明なし・型なしの既定値を与える。 */
export function parameterFixture(input: ParameterInput): FunctionParameter {
  return { optional: false, description: '', code: null, ...input };
}
