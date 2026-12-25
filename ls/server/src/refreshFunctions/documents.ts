import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TextDocument } from 'vscode-languageserver-textdocument';
import { type DocumentRevision, sameDocumentRevision } from '../documentRevision';
import type { ZshFileHydration, ZshHydrator } from '../zshHydrator';
import { createZshFileHydration } from '../zshHydrator';
import { projectFileFunctions } from './projection';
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

function sourcePath(uri: string): string | null {
  try {
    return fileURLToPath(uri);
  } catch {
    return null;
  }
}

function snapshotForDocument(
  document: TextDocument,
  hydrator: ZshHydrator,
  previous: DocumentSnapshots,
): readonly (readonly [string, DocumentSnapshot])[] {
  const sourceFile = sourcePath(document.uri);

  if (!sourceFile?.endsWith('.zsh')) {
    return [];
  }

  const revision: DocumentRevision = { version: document.version, content: document.getText() };
  const cached = previous.get(document.uri);
  const relative = hydrator.projectRoot ? path.relative(hydrator.projectRoot, sourceFile) : '';
  const entry = hydrator.files.get(relative);
  const project =
    entry?.fingerprint.kind === 'document' &&
    sameDocumentRevision(entry.fingerprint.revision, revision)
      ? { file: entry, revision: entry.fingerprint.revision }
      : undefined;

  if (
    cached &&
    sameDocumentRevision(cached.revision, revision) &&
    (project
      ? cached.kind === 'project' && cached.file === project.file
      : cached.kind === 'local' && cached.options === hydrator.options)
  ) {
    return [[document.uri, cached]];
  }

  if (project) {
    return [
      [
        document.uri,
        {
          kind: 'project',
          revision: project.revision,
          file: project.file,
        },
      ],
    ];
  }

  const file = createZshFileHydration({
    sourceFile,
    file: sourceFile,
    content: revision.content,
    options: hydrator.options,
  });

  return [
    [
      document.uri,
      {
        kind: 'local',
        revision,
        file,
        targets: projectFileFunctions(file),
        options: hydrator.options,
      },
    ],
  ];
}

export function documentSnapshots(
  documents: readonly TextDocument[],
  hydrator: ZshHydrator,
  previous: DocumentSnapshots,
): DocumentSnapshots {
  const next: DocumentSnapshots = new Map(
    documents.flatMap((document) => snapshotForDocument(document, hydrator, previous)),
  );

  return next.size === previous.size &&
    [...next].every(([uri, value]) => previous.get(uri) === value)
    ? previous
    : next;
}
