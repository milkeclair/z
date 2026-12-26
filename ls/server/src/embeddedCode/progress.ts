import type { CallSource } from '../diagnostics/callSource';
import type { Diagnostics } from '../diagnostics/type';
import type { CallScope } from '../functionResolution/resolveDefinition';
import type { Stack } from '../util/stack';
import type { CodeProgram } from './program';

export type Pending = CallSource & {
  readonly scopes: readonly CallScope[];
  readonly program?: CodeProgram;
};

export type AnalysisProgress = {
  readonly pending: Stack<Pending> | null;
  readonly textBudget: number;
  readonly diagnostics: Stack<readonly Diagnostics[]> | null;
  readonly programs: Stack<CodeProgram> | null;
};
