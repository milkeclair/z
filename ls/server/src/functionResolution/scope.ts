import type { FunctionTargets } from '../refreshFunctions/target';
import type { WordNode } from '../zshParser/ast';

export type FunctionScope = {
  readonly targets: FunctionTargets;
  readonly word: Pick<WordNode, 'range'>;
  readonly parent?: FunctionScope;
};

export type LookupScopes = {
  readonly program?: FunctionScope;
  readonly targets?: FunctionTargets;
};
