import type { TextDocument } from 'vscode-languageserver-textdocument';
import type { ZshHydrator } from '../zshHydrator/hydrator';
import { refreshZshHydrator } from '../zshHydrator/hydrator';
import type { DocumentSnapshots } from './documents';
import { documentSnapshots } from './documents';
import type { FileFunctionProjections } from './projection';
import { projectFunctions } from './projection';
import type { FunctionTargets } from './target';

export type FunctionSnapshot = {
  readonly hydrator: ZshHydrator;
  readonly libraryHydrator: ZshHydrator;
  readonly targets: FunctionTargets;
  readonly documents: DocumentSnapshots;
  readonly fileProjections: FileFunctionProjections;
};

const EmptyIndex = refreshZshHydrator({ projectRoot: '', documents: [] });

function createFunctionSnapshot(): FunctionSnapshot {
  return {
    hydrator: EmptyIndex,
    libraryHydrator: EmptyIndex,
    targets: new Map(),
    documents: new Map(),
    fileProjections: new Map(),
  };
}

type RefreshInput = {
  readonly projectRoot: string;
  readonly libraryRoot?: string;
  readonly changedPaths?: readonly string[];
  readonly documents: readonly TextDocument[];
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
  const hydrator = refreshZshHydrator({
    previous: previous.hydrator,
    projectRoot,
    documents,
    changedPaths,
  });
  const libraryHydrator = libraryRoot
    ? refreshZshHydrator({
        previous: previous.libraryHydrator,
        projectRoot: libraryRoot,
        documents,
        changedPaths,
      })
    : EmptyIndex;
  const open = documentSnapshots({
    documents,
    project: hydrator,
    library: libraryHydrator,
    previous: previous.documents,
  });

  if (
    previous.hydrator === hydrator &&
    previous.libraryHydrator === libraryHydrator &&
    open === previous.documents
  ) {
    return previous;
  }

  const projection = projectFunctions(
    indexedFiles(hydrator.files, libraryHydrator.files),
    previous,
  );

  return {
    hydrator,
    libraryHydrator,
    targets: projection.targets,
    documents: open,
    fileProjections: projection.fileProjections,
  };
}

function* indexedFiles(project: ZshHydrator['files'], library: ZshHydrator['files']) {
  yield* project.values();
  yield* library.values();
}
