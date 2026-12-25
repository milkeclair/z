import type { FunctionTargets } from '../refreshFunctions/target';

export type FunctionScope = {
  readonly targets: FunctionTargets;
  readonly offsetInParent: number;
  readonly parent?: FunctionScope;
};

export type LookupScopes = {
  readonly scope?: FunctionScope;
  readonly documentTargets?: FunctionTargets;
};

export type LookupLocation = LookupScopes & {
  readonly sourceFile: string;
  readonly offset: number;
};
