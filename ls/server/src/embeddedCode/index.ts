import type { CallSource } from '../diagnostics/callSource';
import { analyzeCalls } from '../diagnostics/calls';
import { collectIgnoreControls } from '../diagnostics/controls';
import type { Diagnostics } from '../diagnostics/type';
import { codeRange } from '../embeddedSource/sourceMap';
import { documentedParameters } from '../functionResolution/documentedParameters';
import type { DefinitionProject } from '../functionResolution/project';
import { again, done, loop } from '../util/loop';
import { pushStack, stackValues } from '../util/stack';
import type { ZshFileHydration } from '../zshHydrator';
import { codeArguments } from './arguments';
import { expandArgument } from './expansion';
import { DEFAULT_CODE_LIMITS } from './limits';
import type { CodeProgram } from './program';
import type { AnalysisProgress, Pending } from './progress';

type AnalysisEnvironment = {
  readonly root: ZshFileHydration;
  readonly project: DefinitionProject;
  readonly maxDepth: number;
};

function analyzePending({
  progress,
  current,
  environment,
}: {
  readonly progress: AnalysisProgress;
  readonly current: Pending;
  readonly environment: AnalysisEnvironment;
}): AnalysisProgress {
  const sourceMap = current.program?.embedding.positions.root;
  const complete = current.program?.complete ?? true;
  const ignores = sourceMap ? collectIgnoreControls(current.file.analysis.ast.comments) : undefined;
  const analysis = analyzeCalls({
    project: environment.project,
    source: current,
    options: {
      scopes: current.scopes,
      mapRange: sourceMap ? (range) => codeRange(sourceMap, range) : undefined,
      ignores,
    },
  });
  const reported: AnalysisProgress = {
    ...progress,
    diagnostics: complete
      ? pushStack(analysis.diagnostics, progress.diagnostics)
      : progress.diagnostics,
  };

  return analysis.targets.entries().reduce((progress, [command, target]) => {
    const parameters = documentedParameters(target);
    const batch = codeArguments({
      words: command.syntax.arguments,
      parameters,
      context: current.context,
      maxText: progress.textBudget,
      mode: 'editing',
    });
    const bounded: AnalysisProgress = {
      pending: progress.pending,
      textBudget: progress.textBudget - batch.inspected,
      diagnostics: progress.diagnostics,
      programs: progress.programs,
    };

    return batch.arguments.reduce(
      (previous, argument) =>
        expandArgument(previous, {
          argument,
          root: environment.root,
          current,
          maxDepth: environment.maxDepth,
          ignores,
        }),
      bounded,
    );
  }, reported);
}

/** 明示スタックと文字数上限を共有し、診断と編集に使う埋め込みASTを一度だけ生成する。 */
export function analyzeEmbeddedCode({
  project,
  source,
  limits = {},
}: {
  readonly project: DefinitionProject;
  readonly source: CallSource;
  readonly limits?: {
    readonly maxDepth?: number;
    readonly maxText?: number;
  };
}): {
  readonly diagnostics: readonly Diagnostics[];
  readonly programs: readonly CodeProgram[];
} {
  const environment: AnalysisEnvironment = {
    root: source.file,
    project,
    maxDepth: limits.maxDepth ?? DEFAULT_CODE_LIMITS.depth,
  };
  const initial: AnalysisProgress = {
    pending: pushStack({ ...source, scopes: [] }),
    diagnostics: null,
    programs: null,
    textBudget: limits.maxText ?? DEFAULT_CODE_LIMITS.text,
  };

  return loop<
    AnalysisProgress,
    {
      readonly diagnostics: readonly Diagnostics[];
      readonly programs: readonly CodeProgram[];
    }
  >(initial, (progress) => {
    if (!progress.pending) {
      return done({
        diagnostics: Array.from(stackValues(progress.diagnostics)).toReversed().flat(),
        programs: Array.from(stackValues(progress.programs)).toReversed(),
      });
    }

    return again(
      analyzePending({
        progress: { ...progress, pending: progress.pending.next },
        current: progress.pending.value,
        environment,
      }),
    );
  });
}
