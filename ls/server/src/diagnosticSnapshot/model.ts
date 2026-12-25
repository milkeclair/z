import type { FileFacts } from '../diagnostics/facts';
import type { ResolutionContext } from '../diagnostics/resolutionContext';
import type { Diagnostics } from '../diagnostics/type';
import type { CodeProgram } from '../embeddedCode/program';
import type { FunctionTargets } from '../refreshFunctions/target';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';

export type DiagnosticInput = {
  readonly file: ZshFileHydration;
  readonly version: number | null;
  readonly project: boolean;
};

export type AnalyzedInput = DiagnosticInput & {
  readonly facts: FileFacts;
};

export type FileDiagnostics = {
  readonly source: AnalyzedInput;
  readonly items: readonly Diagnostics[];
  readonly codePrograms: readonly CodeProgram[];
  readonly resultId: string;
};

export type DiagnosticSnapshot = {
  readonly revision: number;
  readonly targets: FunctionTargets;
  readonly context: ResolutionContext;
  readonly files: ReadonlyMap<string, FileDiagnostics>;
};
