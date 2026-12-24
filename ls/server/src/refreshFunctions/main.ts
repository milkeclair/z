import type { Func } from '../getFunctions/type';
import type { TextDocument, TextDocuments } from '../vscode_type';
import type { ZshHydrator } from '../zshHydrator';
import { EmptyZshHydrator, refreshZshHydrator } from '../zshHydrator';
import type { DocumentSnapshots } from './documents';
import { documentSnapshots } from './documents';
import type { FileFunctionProjections } from './projection';
import { functionFiles, projectFunctions } from './projection';
import type { FunctionTargets } from './target';

export type FunctionSnapshot = {
  readonly hydrator: ZshHydrator;
  readonly libraryHydrator: ZshHydrator;
  readonly functions: readonly Func[];
  readonly targets: FunctionTargets;
  readonly documents: DocumentSnapshots;
  readonly fileProjections: FileFunctionProjections;
};

export function createFunctionSnapshot(): FunctionSnapshot {
  return {
    hydrator: EmptyZshHydrator,
    libraryHydrator: EmptyZshHydrator,
    functions: [],
    targets: new Map(),
    documents: new Map(),
    fileProjections: new Map(),
  };
}

type RefreshInput = {
  readonly projectRoot: string;
  readonly libraryRoot?: string;
  readonly changedPaths?: readonly string[];
  readonly documents: readonly TextDocument[] | TextDocuments<TextDocument>;
};

export function refreshFunctionSnapshot({
  projectRoot,
  libraryRoot = '',
  documents,
  changedPaths,
  previous = createFunctionSnapshot(),
}: RefreshInput & {
  readonly previous?: FunctionSnapshot;
}): FunctionSnapshot {
  const inputs = 'all' in documents ? documents.all() : documents;
  const hydrator = refreshZshHydrator({
    previous: previous.hydrator,
    projectRoot,
    documents: inputs,
    changedPaths,
  });
  const libraryHydrator = libraryRoot
    ? refreshZshHydrator({
        previous: previous.libraryHydrator,
        projectRoot: libraryRoot,
        documents: inputs,
        changedPaths,
      })
    : EmptyZshHydrator;
  const open = documentSnapshots(inputs, hydrator, previous.documents, libraryHydrator);

  if (
    previous.hydrator === hydrator &&
    previous.libraryHydrator === libraryHydrator &&
    open === previous.documents
  ) {
    return previous;
  }

  const projection = sameFunctionFiles(previous, hydrator, libraryHydrator)
    ? {
        functions: previous.functions,
        targets: previous.targets,
        fileProjections: previous.fileProjections,
      }
    : projectFunctions(hydrator, previous.fileProjections, libraryHydrator);

  return {
    hydrator,
    libraryHydrator,
    functions: projection.functions,
    targets: projection.targets,
    documents: open,
    fileProjections: projection.fileProjections,
  };
}

export function refreshFunctions(input: RefreshInput): readonly Func[] {
  return refreshFunctionSnapshot(input).functions;
}

function sameFunctionFiles(
  previous: FunctionSnapshot,
  hydrator: ZshHydrator,
  libraryHydrator: ZshHydrator,
): boolean {
  const before = functionFiles(previous.hydrator, previous.libraryHydrator);
  const after = functionFiles(hydrator, libraryHydrator);

  return before.length === after.length && before.every((entry, index) => after[index] === entry);
}
