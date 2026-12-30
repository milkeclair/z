import { DiagnosticSeverity } from 'vscode-languageserver/node';
import type { IgnoreControls } from '../diagnostics/controls';
import { collectIgnoreControls } from '../diagnostics/controls';
import { mergeDeclarations } from '../diagnostics/declarations';
import { collectFileFacts } from '../diagnostics/facts';
import { syntaxDiagnostics } from '../diagnostics/syntax';
import type { Diagnostics } from '../diagnostics/type';
import { codeRange } from '../embeddedSource/sourceMap';
import { protocolRange } from '../protocol/range';
import { pushStack } from '../util/stack';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { CodeArgument } from './arguments';
import { type CodeProgram, createCodeProgram } from './program';
import type { AnalysisProgress, Pending } from './progress';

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

export function expandArgument(
  progress: AnalysisProgress,
  context: ExpansionContext,
): AnalysisProgress {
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
  const facts = collectFileFacts(child.analysis, child);

  const pending: Pending = {
    file: child,
    calls: facts.calls,
    context: {
      ...current.context,
      classFiles: [...(current.context.classFiles ?? []), child.indexes.classes],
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
