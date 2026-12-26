import path from 'node:path';
import type { TextDocument } from 'vscode-languageserver-textdocument';
import { DocumentRevision } from '../util/documentRevision';
import { localFilePath } from '../util/localFilePath';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import { hydrateZshFile } from '../zshHydrator/fileHydration';
import type { ZshHydrator } from '../zshHydrator/hydrator';
import { projectFileFunctions } from './projectFileFunctions';
import type { FunctionTargets } from './target';

type DocumentSnapshot = {
  readonly revision: DocumentRevision;
  readonly file: ZshFileHydration;
} & (
  | { readonly kind: 'project' }
  | {
      readonly kind: 'local';
      readonly targets: FunctionTargets;
      readonly options: ZshHydrator['options'];
    }
);

export type DocumentSnapshots = ReadonlyMap<string, DocumentSnapshot>;

type DocumentProject = Pick<ZshHydrator, 'projectRoot' | 'files' | 'options'>;

function registeredDocument({
  index,
  sourceFile,
  revision,
}: {
  readonly index: DocumentProject | undefined;
  readonly sourceFile: string;
  readonly revision: DocumentRevision;
}) {
  if (!index?.projectRoot) {
    return undefined;
  }

  const entry = index.files.get(path.relative(index.projectRoot, sourceFile));

  return entry?.fingerprint.kind === 'document' &&
    DocumentRevision.same(entry.fingerprint.revision, revision)
    ? { file: entry, revision: entry.fingerprint.revision }
    : undefined;
}

function snapshotForDocument({
  document,
  project,
  library,
  previous,
}: {
  readonly document: Pick<TextDocument, 'uri' | 'version' | 'getText'>;
  readonly project: DocumentProject;
  readonly library?: DocumentProject;
  readonly previous: DocumentSnapshots;
}): DocumentSnapshot | null {
  const sourceFile = localFilePath(document.uri);

  if (!sourceFile?.endsWith('.zsh')) {
    return null;
  }

  const revision = DocumentRevision.capture(document);
  const cached = previous.get(document.uri);
  const projectEntry = registeredDocument({ index: project, sourceFile, revision });

  if (projectEntry) {
    if (
      cached?.kind === 'project' &&
      cached.file === projectEntry.file &&
      DocumentRevision.same(cached.revision, revision)
    ) {
      return cached;
    }

    return { kind: 'project', revision: projectEntry.revision, file: projectEntry.file };
  }

  const libraryEntry = registeredDocument({ index: library, sourceFile, revision });

  return localSnapshot({
    sourceFile,
    revision,
    registered: libraryEntry,
    cached,
    options: libraryEntry ? (library?.options ?? project.options) : project.options,
  });
}

type LocalSnapshotInput = {
  readonly sourceFile: string;
  readonly revision: DocumentRevision;
  readonly registered: ReturnType<typeof registeredDocument>;
  readonly cached: DocumentSnapshot | undefined;
  readonly options: ZshHydrator['options'];
};

/** workspace外の文書は自身の名前索引を保持し、ライブラリに登録済みなら解析結果を共有する。 */
function localSnapshot({
  sourceFile,
  revision,
  registered,
  cached,
  options,
}: LocalSnapshotInput): DocumentSnapshot {
  if (
    cached?.kind === 'local' &&
    DocumentRevision.same(cached.revision, revision) &&
    cached.options === options &&
    (registered ? cached.file === registered.file : cached.file.file === sourceFile)
  ) {
    return cached;
  }

  const file =
    registered?.file ??
    hydrateZshFile({
      sourceFile,
      file: sourceFile,
      content: revision.content,
      options,
    });

  return {
    kind: 'local',
    revision: registered?.revision ?? revision,
    file,
    targets: projectFileFunctions(file),
    options,
  };
}

export function documentSnapshots({
  documents,
  project,
  library,
  previous,
}: {
  readonly documents: readonly TextDocument[];
  readonly project: DocumentProject;
  readonly library?: DocumentProject;
  readonly previous: DocumentSnapshots;
}): DocumentSnapshots {
  const next = new Map<string, DocumentSnapshot>();

  for (const document of documents) {
    const snapshot = snapshotForDocument({ document, project, library, previous });

    if (snapshot) {
      next.set(document.uri, snapshot);
    }
  }

  return next.size === previous.size &&
    next.entries().every(([uri, value]) => previous.get(uri) === value)
    ? previous
    : next;
}
