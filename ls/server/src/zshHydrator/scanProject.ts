import { globSync } from 'glob';
import type { HydrationOptions } from './directive';
import { hydrateDiskFile } from './diskEntry';
import { hydrateOpenDocument } from './documentEntry';
import type { ZshHydrator } from './hydrator';
import type { DocumentInput } from './inputs';

export function scanProject({
  previous,
  projectRoot,
  documents,
  options,
}: {
  readonly options: HydrationOptions;
  readonly previous: Pick<ZshHydrator, 'files' | 'options'>;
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
  const files = new Map(diskEntries.map((entry) => [entry.file, entry]));

  for (const input of documents) {
    if (!diskFileSet.has(input.relativePath)) {
      const entry = hydrateOpenDocument({
        cached: previous.files.get(input.relativePath),
        input,
        options: previous.options,
      });

      files.set(entry.file, entry);
    }
  }

  return {
    projectRoot,
    options,
    files,
    diskPaths: diskFileSet,
  };
}
