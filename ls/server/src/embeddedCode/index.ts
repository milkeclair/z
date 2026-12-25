import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { analyzeCalls } from '../diagnostics/calls';
import type { ResolutionContext } from '../diagnostics/commandResolution';
import type { IgnoreControls } from '../diagnostics/controls';
import { collectIgnoreControls, ignored } from '../diagnostics/controls';
import { type Declarations, mergeDeclarations } from '../diagnostics/declarations';
import { collectFileFacts } from '../diagnostics/facts';
import { syntaxDiagnostics } from '../diagnostics/syntax';
import type { Diagnostics } from '../diagnostics/type';
import type { EmbeddedSource } from '../embeddedSource/embedding';
import {
  type CodeSourceMap,
  codeRange,
  createCodeSourceMap,
  textLineStarts,
} from '../embeddedSource/sourceMap';
import type { CallScope } from '../functionResolution/resolveDefinition';
import type { FunctionScope } from '../functionResolution/scope';
import { protocolRange } from '../protocol/range';
import type { FunctionSnapshot } from '../refreshFunctions/main';
import { projectFileFunctions } from '../refreshFunctions/projection';
import type { FunctionTargets } from '../refreshFunctions/target';
import { again, done, loop } from '../util/loop';
import { pushStack, type Stack, stackValues } from '../util/stack';
import type { ZshFileHydration } from '../zshHydrator';
import { createZshFileHydration, documentationOf } from '../zshHydrator';
import type { SimpleCommandNode } from '../zshParser/ast';
import type { CodeArgument } from './arguments';
import { codeArguments } from './arguments';
import { DEFAULT_CODE_LIMITS } from './limits';

export type CodeProgram = {
  readonly document: {
    readonly root: ZshFileHydration;
    readonly parsed: ZshFileHydration;
  };
  readonly embedding: EmbeddedSource;
  readonly scope: FunctionScope;
  readonly complete: boolean;
  readonly depth: number;
};

type Pending = {
  readonly file: ZshFileHydration;
  readonly calls: readonly SimpleCommandNode[];
  readonly context: ResolutionContext;
  readonly scopes: readonly CallScope[];
  readonly program?: CodeProgram;
};

/** 内側の定義を公開索引へ加えず、表示位置だけを元のファイルへ対応付ける。 */
function programTargets(
  file: ZshFileHydration,
  source: CodeSourceMap,
  name: string,
): FunctionTargets {
  return new Map(
    [...projectFileFunctions(file)].map(([key, targets]) => [
      key,
      targets.map((target) => ({
        ...target,
        location: { ...target.location, displayPath: name, source },
      })),
    ]),
  );
}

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
  readonly complete: boolean;
  readonly sourceMap: CodeSourceMap | undefined;
  readonly ignores: IgnoreControls | undefined;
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

function inheritedContext(
  parent: ResolutionContext,
  declarations: Declarations,
): ResolutionContext {
  return {
    ...parent,
    declarations: mergeDeclarations(parent.declarations, declarations),
  };
}

function expandArgument(
  progress: AnalysisProgress,
  argument: CodeArgument,
  context: ExpansionContext,
): AnalysisProgress {
  const { current, root, maxDepth, complete, sourceMap, ignores } = context;

  if (argument.kind === 'limit' || (current.program?.depth ?? 0) >= maxDepth) {
    const report =
      complete &&
      (!ignores || !ignored(ignores, argument.word.range.start.line, 'embedded-analysis-limit'));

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

  const source = createCodeSourceMap(argument.word, argument.source, sourceMap);
  const localSource = sourceMap ? createCodeSourceMap(argument.word, argument.source) : source;
  const child = createZshFileHydration({
    sourceFile: root.sourceFile,
    file: `${current.file.file}#code:${argument.word.range.start.offset}`,
    content: argument.source.text,
  });
  const program: CodeProgram = {
    document: { root, parsed: child },
    embedding: {
      word: argument.word,
      decoded: {
        literal: argument.source,
        prefix: argument.prefix,
        lineStarts: textLineStarts(argument.source.text),
      },
      positions: { root: source, local: localSource },
      parent: current.program?.embedding,
    },
    scope: {
      targets: programTargets(child, source, root.file),
      offsetInParent: argument.word.range.start.offset,
      parent: current.program?.scope,
    },
    complete: complete && !argument.source.unterminated,
    depth: (current.program?.depth ?? 0) + 1,
  };
  const facts = collectFileFacts(child.analysis);

  const pending: Pending = {
    file: child,
    calls: facts.calls,
    context: inheritedContext(current.context, facts.declarations),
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

/** 明示スタックと文字数上限を共有し、診断と編集に使う埋め込みASTを一度だけ生成する。 */
export function analyzeEmbeddedCode(
  snapshot: FunctionSnapshot,
  file: ZshFileHydration,
  calls: readonly SimpleCommandNode[],
  context: ResolutionContext,
  limits: {
    readonly maxDepth?: number;
    readonly maxText?: number;
  } = {},
): {
  readonly diagnostics: readonly Diagnostics[];
  readonly programs: readonly CodeProgram[];
} {
  const maxDepth = limits.maxDepth ?? DEFAULT_CODE_LIMITS.depth;
  const initial: AnalysisProgress = {
    pending: pushStack({ file, calls, context, scopes: [] }),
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

    const current = state.pending.value;
    const sourceMap = current.program?.embedding.positions.root;
    const complete = current.program?.complete ?? true;
    const ignores = sourceMap
      ? collectIgnoreControls(current.file.analysis.ast.comments)
      : undefined;
    const analysis = analyzeCalls(snapshot, current.file, current.calls, current.context, {
      scopes: current.scopes,
      mapRange: sourceMap ? (range) => codeRange(sourceMap, range) : undefined,
      ignores,
    });
    const reported: AnalysisProgress = {
      ...state,
      pending: state.pending.next,
      diagnostics: complete
        ? pushStack(analysis.diagnostics, state.diagnostics)
        : state.diagnostics,
    };

    const next = [...analysis.targets].reduce((progress, [command, target]) => {
      const parameters = (documentationOf(target)?.parameters ?? []).map(
        ({ parameter }) => parameter,
      );
      const batch = codeArguments({
        words: command.syntax.arguments,
        parameters,
        context: current.context,
        maxText: progress.textBudget,
        mode: 'editing',
      });
      const bounded = { ...progress, textBudget: progress.textBudget - batch.inspected };

      return batch.arguments.reduce(
        (previous, argument) =>
          expandArgument(previous, argument, {
            root: file,
            current,
            maxDepth,
            sourceMap,
            complete,
            ignores,
          }),
        bounded,
      );
    }, reported);

    return again(next);
  });
}
