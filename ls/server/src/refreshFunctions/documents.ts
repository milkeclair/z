import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TextDocument } from 'vscode-languageserver-textdocument';
import { type DocumentRevision, sameDocumentRevision } from '../documentRevision';
import type { ZshFileHydration, ZshHydrator } from '../zshHydrator';
import { createZshFileHydration } from '../zshHydrator';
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

function sourcePath(uri: string): string | null {
  try {
    return fileURLToPath(uri);
  } catch {
    return null;
  }
}

function snapshotForDocument({
  document,
  project,
  previous,
}: {
  readonly document: Pick<TextDocument, 'uri' | 'version' | 'getText'>;
  readonly project: DocumentProject;
  readonly previous: DocumentSnapshots;
}): DocumentSnapshot | null {
  const sourceFile = sourcePath(document.uri);

  if (!sourceFile?.endsWith('.zsh')) {
    return null;
  }

  const revision: DocumentRevision = { version: document.version, content: document.getText() };
  const cached = previous.get(document.uri);
  const relative = project.projectRoot ? path.relative(project.projectRoot, sourceFile) : '';
  const entry = project.files.get(relative);
  const registered =
    entry?.fingerprint.kind === 'document' &&
    sameDocumentRevision(entry.fingerprint.revision, revision)
      ? { file: entry, revision: entry.fingerprint.revision }
      : undefined;

  if (
    cached &&
    sameDocumentRevision(cached.revision, revision) &&
    (registered
      ? cached.kind === 'project' && cached.file === registered.file
      : cached.kind === 'local' && cached.options === project.options)
  ) {
    return cached;
  }

  if (registered) {
    return { kind: 'project', revision: registered.revision, file: registered.file };
  }

  const file = createZshFileHydration({
    sourceFile,
    file: sourceFile,
    content: revision.content,
    options: project.options,
  });

  return {
    kind: 'local',
    revision,
    file,
    targets: projectFileFunctions(file),
    options: project.options,
  };
}

export function documentSnapshots({
  documents,
  project,
  previous,
}: {
  readonly documents: readonly TextDocument[];
  readonly project: DocumentProject;
  readonly previous: DocumentSnapshots;
}): DocumentSnapshots {
  const next = new Map<string, DocumentSnapshot>();

  for (const document of documents) {
    const snapshot = snapshotForDocument({ document, project, previous });

    if (snapshot) {
      next.set(document.uri, snapshot);
    }
  }

  return next.size === previous.size &&
    next.entries().every(([uri, value]) => previous.get(uri) === value)
    ? previous
    : next;
}
