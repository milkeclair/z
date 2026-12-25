import { DiagnosticSeverity } from 'vscode-languageserver/node';
import type { CallSource } from '../diagnostics/callSource';
import { analyzeCalls } from '../diagnostics/calls';
import type { IgnoreControls } from '../diagnostics/controls';
import { collectIgnoreControls } from '../diagnostics/controls';
import { mergeDeclarations } from '../diagnostics/declarations';
import { collectFileFacts } from '../diagnostics/facts';
import { syntaxDiagnostics } from '../diagnostics/syntax';
import type { Diagnostics } from '../diagnostics/type';
import { codeRange } from '../embeddedSource/sourceMap';
import { documentedParameters } from '../functionResolution/documentedParameters';
import type { DefinitionProject } from '../functionResolution/project';
import type { CallScope } from '../functionResolution/resolveDefinition';
import { protocolRange } from '../protocol/range';
import { again, done, loop } from '../util/loop';
import { pushStack, type Stack, stackValues } from '../util/stack';
import type { ZshFileHydration } from '../zshHydrator';
import type { CodeArgument } from './arguments';
import { codeArguments } from './arguments';
import { DEFAULT_CODE_LIMITS } from './limits';
import { type CodeProgram, createCodeProgram } from './program';

type Pending = CallSource & {
  readonly scopes: readonly CallScope[];
  readonly program?: CodeProgram;
};

type AnalysisProgress = {
  readonly pending: Stack<Pending> | null;
  readonly textBudget: number;
  readonly diagnostics: Stack<readonly Diagnostics[]> | null;
  readonly programs: Stack<CodeProgram> | null;
};

type ExpansionContext = {
  readonly root: ZshFileHydration;
  readonly current: Pending;
  readonly maxDepth: number;
  readonly ignores: IgnoreControls | undefined;
  readonly argument: CodeArgument;
};

function embeddedSyntax(program: CodeProgram): readonly Diagnostics[] {
  if (!program.complete) {
    return [];
  }

  const child = program.document.parsed;

  return syntaxDiagnostics(child.analysis.diagnostics, {
    controls: collectIgnoreControls(child.analysis.ast.comments),
    mapRange: (range) => codeRange(program.embedding.positions.root, range),
  });
}

function expandArgument(progress: AnalysisProgress, context: ExpansionContext): AnalysisProgress {
  const { current, root, maxDepth, ignores, argument } = context;
  const complete = current.program?.complete ?? true;
  const sourceMap = current.program?.embedding.positions.root;

  if (argument.kind === 'limit' || (current.program?.depth ?? 0) >= maxDepth) {
    const report =
      complete && !ignores?.matches(argument.word.range.start.line, 'embedded-analysis-limit');

    return report
      ? {
          ...progress,
          diagnostics: pushStack(
            [
              {
                severity: DiagnosticSeverity.Warning,
                code: 'embedded-analysis-limit',
                source: 'z-ls',
                range: protocolRange(
                  sourceMap ? codeRange(sourceMap, argument.word.range) : argument.word.range,
                ),
                message: 'Embedded code exceeds the analysis budget.',
              },
            ],
            progress.diagnostics,
          ),
        }
      : progress;
  }

  const program = createCodeProgram({
    root,
    parentProgram: current.program,
    argument,
  });
  const child = program.document.parsed;
  const facts = collectFileFacts(child.analysis);

  const pending: Pending = {
    file: child,
    calls: facts.calls,
    context: {
      ...current.context,
      declarations: mergeDeclarations(current.context.declarations, facts.declarations),
    },
    program,
    scopes: [{ file: current.file, offset: argument.word.range.start.offset }, ...current.scopes],
  };

  return {
    ...progress,
    programs: pushStack(program, progress.programs),
    diagnostics: pushStack(embeddedSyntax(program), progress.diagnostics),
    pending: pushStack(pending, progress.pending),
  };
}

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
  >(initial, (state) => {
    if (!state.pending) {
      return done({
        diagnostics: Array.from(stackValues(state.diagnostics)).toReversed().flat(),
        programs: Array.from(stackValues(state.programs)).toReversed(),
      });
    }

    return again(
      analyzePending({
        progress: { ...state, pending: state.pending.next },
        current: state.pending.value,
        environment,
      }),
    );
  });
}
