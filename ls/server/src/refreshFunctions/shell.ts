import path from 'node:path';
import { hydrateDiskFile } from '../zshHydrator/diskEntry';
import type { ZshHydrationEntry } from '../zshHydrator/entry';
import type { ZshHydrator } from '../zshHydrator/hydrator';
import { projectFileFunctions } from './projectFileFunctions';
import type { FunctionTarget, FunctionTargets } from './target';

export type ShellFunctionIndex = {
  readonly sources: ReadonlyMap<string, string>;
  readonly roots: { readonly project: string; readonly library: string };
  readonly paths: ReadonlySet<string>;
  readonly files: ReadonlyMap<string, ZshHydrationEntry>;
  readonly targets: FunctionTargets;
};

const maxDefinitionBytes = 2_097_152;

function readDefinition({
  project,
  filename,
  cached,
}: {
  readonly project: Pick<ZshHydrator, 'projectRoot' | 'options'>;
  readonly filename: string;
  readonly cached?: ZshHydrationEntry;
}) {
  const projectRoot = project.projectRoot || process.cwd();

  try {
    return hydrateDiskFile({
      cached,
      projectRoot,
      relativePath: path.relative(projectRoot, filename),
      options: project.options,
      maxBytes: maxDefinitionBytes,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      (error.code === 'EACCES' || error.code === 'EPERM')
    ) {
      return null;
    }

    throw error;
  }
}

// 同じファイルにある別の関数まで登録すると、シェルが読み込んでいない関数にも契約が適用される。
function shellTargets(
  sources: ReadonlyMap<string, string>,
  files: ShellFunctionIndex['files'],
): FunctionTargets {
  const targets = new Map<string, readonly FunctionTarget[]>();

  for (const [filename, file] of files) {
    for (const [name, matches] of projectFileFunctions(file)) {
      if (sources.get(name) === filename && matches.length === 1) {
        targets.set(name, matches);
      }
    }
  }

  return targets;
}

function isIndexed(
  { projectRoot, files }: Pick<ZshHydrator, 'projectRoot' | 'files'>,
  filename: string,
) {
  return projectRoot !== '' && files.has(path.relative(projectRoot, filename));
}

function needsRead({
  cached,
  changed,
  filename,
}: {
  readonly cached?: ShellFunctionIndex;
  readonly changed?: ReadonlySet<string>;
  readonly filename: string;
}) {
  return !cached || !changed || changed.has(filename);
}

type ShellInput = {
  readonly sources?: ReadonlyMap<string, string>;
  readonly project: ZshHydrator;
  readonly library: ZshHydrator;
  readonly previous?: ShellFunctionIndex;
  readonly changedPaths?: readonly string[];
};

export function refreshShellFunctions({
  sources,
  project,
  library,
  previous,
  changedPaths,
}: ShellInput): ShellFunctionIndex | undefined {
  if (!sources?.size) {
    return undefined;
  }

  const root = project.projectRoot;
  const libraryRoot = library.projectRoot;
  const cached =
    previous?.sources === sources &&
    previous.roots.project === root &&
    previous.roots.library === libraryRoot
      ? previous
      : undefined;
  const changes = changedPaths?.map((filename) => path.resolve(root, filename));

  if (cached && changes && !changes.some((filename) => cached.paths.has(filename))) {
    return cached;
  }

  const paths =
    cached?.paths ?? new Set([...sources.values()].filter((filename) => path.isAbsolute(filename)));
  const files = readFiles({ project, library, paths, cached, changes });

  if (cached && sameEntries(cached.files, files)) {
    return cached;
  }

  return {
    sources,
    roots: { project: root, library: libraryRoot },
    paths,
    files,
    targets: shellTargets(sources, files),
  };
}

type FileSelection = {
  readonly project: ZshHydrator;
  readonly library: Pick<ZshHydrator, 'projectRoot' | 'files'>;
  readonly paths: ReadonlySet<string>;
  readonly cached?: ShellFunctionIndex;
  readonly changes?: readonly string[];
};

function readFiles({ project, library, paths, cached, changes }: FileSelection) {
  const files = new Map<string, ZshHydrationEntry>();
  const changed = changes ? new Set(changes) : undefined;

  for (const filename of paths) {
    // 開いているファイルの古いディスク版を外部関数として再登録すると、削除した名前が候補に残る。
    if (isIndexed(project, filename) || isIndexed(library, filename)) {
      continue;
    }

    const prior = cached?.files.get(filename);
    const file = needsRead({ cached, changed, filename })
      ? readDefinition({ project, filename, cached: prior })
      : prior;

    if (file) {
      files.set(filename, file);
    }
  }

  return files;
}

function sameEntries(previous: ShellFunctionIndex['files'], files: ShellFunctionIndex['files']) {
  return (
    previous.size === files.size &&
    files.entries().every(([name, file]) => previous.get(name) === file)
  );
}
