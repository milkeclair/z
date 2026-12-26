import { collectIgnoreControls } from '../diagnostics/controls';
import { mergeDeclarations } from '../diagnostics/declarations';
import type { ResolutionContext } from '../diagnostics/resolutionContext';
import type { Diagnostics } from '../diagnostics/type';
import { analyzeEmbeddedCode } from '../embeddedCode';
import type { DefinitionProject } from '../functionResolution/project';
import type { CommentNode } from '../zshParser/ast';
import type { AnalyzedInput, FileDiagnostics } from './model';

export type DiagnosticEnvironment = {
  readonly project: DefinitionProject;
  readonly context: ResolutionContext;
  readonly resultId: string;
};

function suppressed(
  comments: readonly CommentNode[],
  diagnostics: readonly Diagnostics[],
): readonly Diagnostics[] {
  const controls = collectIgnoreControls(comments);

  return diagnostics.filter(
    (diagnostic) => !controls.matches(diagnostic.range.start.line, diagnostic.code),
  );
}

/** プロジェクト外の文書の宣言は、その文書の解析環境にだけ足す。 */
export function diagnoseFile(
  input: AnalyzedInput,
  environment: DiagnosticEnvironment,
): FileDiagnostics {
  const context = input.project
    ? environment.context
    : {
        ...environment.context,
        classFiles: [...(environment.context.classFiles ?? []), input.file.indexes.classes],
        declarations: mergeDeclarations(environment.context.declarations, input.facts.declarations),
      };
  const embedded = analyzeEmbeddedCode({
    project: environment.project,
    source: { file: input.file, calls: input.facts.calls, context },
  });

  return {
    source: input,
    resultId: environment.resultId,
    codePrograms: embedded.programs,
    items: suppressed(input.file.analysis.ast.comments, [
      ...input.facts.base,
      ...embedded.diagnostics,
    ]).toSorted(
      (left, right) =>
        left.range.start.line - right.range.start.line ||
        left.range.start.character - right.range.start.character,
    ),
  };
}
