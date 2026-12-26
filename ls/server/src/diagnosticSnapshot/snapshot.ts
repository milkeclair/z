import { ClassMembers } from '../diagnostics/classes';
import {
  combineDeclarations,
  type Declarations,
  sameDeclarations,
} from '../diagnostics/declarations';
import type { ResolutionContext } from '../diagnostics/resolutionContext';
import { sameCallContracts } from '../diagnostics/sameCallContracts';
import type { ShellEnvironment } from '../diagnostics/shellEnvironment';
import type { DefinitionProject } from '../functionResolution/project';
import type { FunctionSnapshot } from '../refreshFunctions/main';
import { createDiagnosticSnapshot } from './create';
import { type DiagnosticEnvironment, diagnoseFile } from './diagnose';
import { diagnosticInputs } from './inputs';
import type { AnalyzedInput, DiagnosticSnapshot, FileDiagnostics } from './model';

function reuseContext(current: ResolutionContext, previous: ResolutionContext): ResolutionContext {
  return current.environment === previous.environment &&
    current.projectRoot === previous.projectRoot &&
    sameDeclarations(current.declarations, previous.declarations) &&
    ClassMembers.sameClassFiles(current.classFiles ?? [], previous.classFiles ?? [])
    ? previous
    : current;
}

/** 各プロジェクト文書の宣言が変わらなければ、集約済みの記号表をそのまま用いる。 */
function projectDeclarations(
  inputs: ReadonlyMap<string, AnalyzedInput>,
  previous: DiagnosticSnapshot,
): Declarations {
  const unchanged =
    inputs.size === previous.files.size &&
    inputs.entries().every(([uri, input]) => {
      const report = previous.files.get(uri);

      return (
        report !== undefined &&
        report.source.project === input.project &&
        (!input.project ||
          sameDeclarations(report.source.facts.declarations, input.facts.declarations))
      );
    });

  return unchanged
    ? previous.context.declarations
    : combineDeclarations(
        inputs
          .values()
          .filter((input) => input.project)
          .map((input) => input.facts.declarations),
      );
}

/** ファイルの解析結果・文書版・所属先と、共有する解決環境が一致する報告を再利用する。 */
function reusableReport(
  input: AnalyzedInput,
  report: FileDiagnostics | undefined,
): report is FileDiagnostics {
  return (
    report !== undefined &&
    report.source.file === input.file &&
    report.source.version === input.version &&
    report.source.project === input.project
  );
}

function reports({
  inputs,
  previous,
  environment,
  reusable,
}: {
  readonly inputs: ReadonlyMap<string, AnalyzedInput>;
  readonly previous: ReadonlyMap<string, FileDiagnostics>;
  readonly environment: DiagnosticEnvironment;
  readonly reusable: boolean;
}): ReadonlyMap<string, FileDiagnostics> {
  const result = new Map<string, FileDiagnostics>();

  for (const [uri, input] of inputs) {
    const cached = previous.get(uri);
    result.set(
      uri,
      reusable && reusableReport(input, cached) ? cached : diagnoseFile(input, environment),
    );
  }

  return result;
}

export function refreshDiagnosticSnapshot({
  snapshot,
  environment,
  previous = createDiagnosticSnapshot(),
}: {
  readonly snapshot: FunctionSnapshot;
  readonly environment: ShellEnvironment;
  readonly previous?: DiagnosticSnapshot;
}): DiagnosticSnapshot {
  const project: DefinitionProject = {
    files: snapshot.hydrator.files,
    targets: snapshot.targets,
  };
  const inputs = diagnosticInputs({
    projectFiles: project.files,
    documents: snapshot.documents,
    previous: previous.files,
  });
  const context = reuseContext(
    {
      declarations: projectDeclarations(inputs, previous),
      classFiles: [...snapshot.libraryHydrator.files.values(), ...project.files.values()]
        .map((file) => file.indexes.classes)
        .filter((classes) => classes.instances.length || classes.definitions.length),
      environment,
      projectRoot: snapshot.hydrator.projectRoot,
    },
    previous.context,
  );
  const reusable =
    previous.context === context && sameCallContracts(previous.targets, project.targets);

  if (
    reusable &&
    previous.targets === project.targets &&
    inputs.size === previous.files.size &&
    inputs.entries().every(([uri, input]) => reusableReport(input, previous.files.get(uri)))
  ) {
    return previous;
  }

  const revision = previous.revision + 1;
  const files = reports({
    inputs,
    previous: previous.files,
    environment: { project, context, resultId: String(revision) },
    reusable,
  });

  return { revision, files, targets: project.targets, context };
}
