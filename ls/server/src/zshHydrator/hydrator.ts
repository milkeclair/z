import { globSync } from 'glob';
import { castDraft, type Draft } from 'immer';
import type { TextDocuments } from 'vscode-languageserver/node';
import type { TextDocument } from 'vscode-languageserver-textdocument';
import { produce } from '../util/produce';
import type { HydrationOptions } from './directive';
import { hydrateDiskFile, statRegularFile } from './diskEntry';
import { hydrateOpenDocument } from './documentEntry';
import type { ZshHydrationEntry } from './entry';
import {
  collectOpenProjectDocuments,
  type DocumentInput,
  isTrackedDiskPath,
  relativeProjectPath,
} from './inputs';

export type ZshHydrator = {
  readonly projectRoot: string;
  readonly options: HydrationOptions;
  readonly files: ReadonlyMap<string, ZshHydrationEntry>;
  readonly diskPaths: ReadonlySet<string>;
};

export const EmptyZshHydrator: ZshHydrator = {
  projectRoot: '',
  options: {},
  files: new Map(),
  diskPaths: new Set(),
};

type RefreshRequest = {
  readonly options?: HydrationOptions;
  readonly previous?: ZshHydrator;
  readonly projectRoot: string;
  readonly documents: readonly TextDocument[] | TextDocuments<TextDocument>;
  // バッファの変更と同時にこれらのディスクパスを照合する。省略すると全走査する。
  // 相対パスはprojectRootを基準に解決する。
  readonly changedPaths?: readonly string[];
};

export function refreshZshHydrator({
  previous = EmptyZshHydrator,
  projectRoot,
  documents,
  options = previous.options,
  changedPaths,
}: RefreshRequest): ZshHydrator {
  if (projectRoot === '') {
    return { ...EmptyZshHydrator, options };
  }

  const compatible =
    previous.projectRoot === projectRoot &&
    JSON.stringify(previous.options) === JSON.stringify(options);
  const inputs = collectOpenProjectDocuments(projectRoot, documents);
  const prior = compatible ? previous : { ...EmptyZshHydrator, options };
  const next =
    changedPaths !== undefined && compatible
      ? reconcileProject({ previous: prior, documents: inputs, changedPaths })
      : scanProject({ previous: prior, projectRoot, options, documents: inputs });
  const priorPaths = [...previous.files.keys()];

  if (
    compatible &&
    next.diskPaths.size === previous.diskPaths.size &&
    [...next.diskPaths].every((file) => previous.diskPaths.has(file)) &&
    next.files.size === previous.files.size &&
    [...next.files].every(
      ([file, entry], index) => priorPaths[index] === file && previous.files.get(file) === entry,
    )
  ) {
    return previous;
  }

  return next;
}

function scanProject({
  previous,
  projectRoot,
  documents,
  options,
}: {
  readonly options: HydrationOptions;
  readonly previous: ZshHydrator;
  readonly projectRoot: string;
  readonly documents: readonly DocumentInput[];
}): ZshHydrator {
  const diskFiles = globSync('**/*.zsh', {
    cwd: projectRoot,
    nodir: true,
    dot: true,
    ignore: ['**/.git/**', '**/node_modules/**'],
  }).toSorted();
  const diskFileSet = new Set(diskFiles);
  const documentsByPath = new Map(documents.map((input) => [input.relativePath, input]));
  const diskEntries = diskFiles.flatMap((relativePath) => {
    const document = documentsByPath.get(relativePath);
    const entry = document
      ? hydrateOpenDocument({ cached: previous.files.get(relativePath), input: document, options })
      : hydrateDiskFile({
          cached: previous.files.get(relativePath),
          projectRoot,
          relativePath,
          options,
        });

    return entry ? [entry] : [];
  });
  const documentOnlyEntries = documents
    .filter((document) => !diskFileSet.has(document.relativePath))
    .map((input) =>
      hydrateOpenDocument({
        cached: previous.files.get(input.relativePath),
        input,
        options: previous.options,
      }),
    );

  const entries = [...diskEntries, ...documentOnlyEntries];

  return {
    projectRoot,
    options,
    files: new Map(entries.map((entry) => [entry.file, entry])),
    diskPaths: diskFileSet,
  };
}

type FileIndex = Pick<ZshHydrator, 'files' | 'diskPaths'>;

/** バッファが開いている間は内容を置換せず、実ファイルの存在だけを照合する。 */
function reconcileDiskPath({
  previous,
  draft,
  filename,
  document,
}: {
  readonly previous: ZshHydrator;
  readonly draft: Draft<FileIndex>;
  readonly filename: string;
  readonly document: DocumentInput | undefined;
}): void {
  if (document) {
    if (isTrackedDiskPath(filename) && statRegularFile(document.absolutePath)) {
      draft.diskPaths.add(filename);
    } else {
      draft.diskPaths.delete(filename);
    }

    return;
  }

  const entry = isTrackedDiskPath(filename)
    ? hydrateDiskFile({
        cached: previous.files.get(filename),
        projectRoot: previous.projectRoot,
        relativePath: filename,
        options: previous.options,
      })
    : null;

  if (entry) {
    draft.files.set(filename, castDraft(entry));
    draft.diskPaths.add(filename);
  } else {
    draft.files.delete(filename);
    draft.diskPaths.delete(filename);
  }
}

function reconcileProject({
  previous,
  documents,
  changedPaths,
}: {
  readonly previous: ZshHydrator;
  readonly documents: readonly DocumentInput[];
  readonly changedPaths: readonly string[];
}): ZshHydrator {
  const open = new Map(documents.map((input) => [input.relativePath, input]));
  const changed = changedPaths
    .map((filename) => relativeProjectPath(previous.projectRoot, filename))
    .filter((filename): filename is string => filename !== null);
  const closed = [...previous.files].flatMap(([filename, entry]) =>
    entry.fingerprint.kind === 'document' && !open.has(filename) ? [filename] : [],
  );
  const added = documents
    .filter((input) => !previous.files.has(input.relativePath))
    .map((input) => input.relativePath);
  const pending = new Set([...changed, ...closed, ...added]);

  const disk = produce({ files: previous.files, diskPaths: previous.diskPaths }, (draft) => {
    for (const filename of pending) {
      reconcileDiskPath({ previous, draft, filename, document: open.get(filename) });
    }

    for (const input of documents) {
      draft.files.set(
        input.relativePath,
        castDraft(
          hydrateOpenDocument({
            cached: previous.files.get(input.relativePath),
            input,
            options: previous.options,
          }),
        ),
      );
    }
  });
  const diskEntries = [...disk.diskPaths].toSorted().flatMap((filename) => {
    const entry = disk.files.get(filename);

    return entry ? [entry] : [];
  });
  const openEntries = documents.flatMap((input) => {
    const entry = disk.files.get(input.relativePath);

    return entry && !disk.diskPaths.has(input.relativePath) ? [entry] : [];
  });

  return {
    ...previous,
    diskPaths: disk.diskPaths,
    files: new Map([...diskEntries, ...openEntries].map((entry) => [entry.file, entry])),
  };
}
