import type { TextDocument } from 'vscode-languageserver-textdocument';
import type { ZshHydrator } from '../zshHydrator/hydrator';
import { EmptyZshHydrator, refreshZshHydrator } from '../zshHydrator/hydrator';
import type { DocumentSnapshots } from './documents';
import { documentSnapshots } from './documents';
import type { FileFunctionProjections } from './projection';
import { projectFunctions } from './projection';
import { refreshShellFunctions, type ShellFunctionIndex } from './shell';
import type { FunctionTargets } from './target';

export type FunctionSnapshot = {
  readonly hydrator: ZshHydrator;
  readonly libraryHydrator: ZshHydrator;
  readonly targets: FunctionTargets;
  readonly documents: DocumentSnapshots;
  readonly cache: {
    readonly targets: FunctionTargets;
    readonly fileProjections: FileFunctionProjections;
    readonly shell?: ShellFunctionIndex;
  };
};

export function createFunctionSnapshot(): FunctionSnapshot {
  return {
    hydrator: EmptyZshHydrator,
    libraryHydrator: EmptyZshHydrator,
    targets: new Map(),
    documents: new Map(),
    cache: { targets: new Map(), fileProjections: new Map() },
  };
}

type RefreshInput = {
  readonly projectRoot: string;
  readonly libraryRoot?: string;
  readonly changedPaths?: readonly string[];
  readonly documents: readonly TextDocument[];
};

export function refreshFunctionSnapshot(
  {
    projectRoot,
    libraryRoot = '',
    documents,
    changedPaths,
    previous = createFunctionSnapshot(),
  }: RefreshInput & {
    readonly previous?: FunctionSnapshot;
  },
  functionSources: ReadonlyMap<string, string> | undefined = previous.cache.shell?.sources,
): FunctionSnapshot {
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
    : EmptyZshHydrator;
  const open = documentSnapshots({
    documents,
    project: hydrator,
    library: libraryHydrator,
    previous: previous.documents,
  });

  const shell = refreshShellFunctions({
    project: hydrator,
    library: libraryHydrator,
    sources: functionSources,
    previous: previous.cache.shell,
    changedPaths,
  });

  if (
    previous.cache.shell === shell &&
    previous.hydrator === hydrator &&
    previous.libraryHydrator === libraryHydrator &&
    open === previous.documents
  ) {
    return previous;
  }

  const projection = projectFunctions(
    indexedFiles(hydrator.files, libraryHydrator.files),
    previous.cache,
  );
  const targets =
    projection.targets === previous.cache.targets && previous.cache.shell === shell
      ? previous.targets
      : withShellTargets(projection.targets, shell?.targets);

  return {
    hydrator,
    libraryHydrator,
    targets,
    documents: open,
    cache: { ...projection, shell },
  };
}

// 同名の外部関数を候補に残すと、定義ジャンプと診断が異なる宣言を選び得る。
function withShellTargets(indexed: FunctionTargets, shell?: FunctionTargets): FunctionTargets {
  if (!shell?.size) {
    return indexed;
  }

  const targets = new Map(indexed);

  for (const [name, definitions] of shell) {
    if (!targets.has(name)) {
      targets.set(name, definitions);
    }
  }

  return targets;
}

function* indexedFiles(project: ZshHydrator['files'], library: ZshHydrator['files']) {
  yield* project.values();
  yield* library.values();
}
