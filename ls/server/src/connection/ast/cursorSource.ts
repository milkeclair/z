import type { TextDocument } from 'vscode-languageserver-textdocument';
import { sameDocumentRevision } from '../../documentRevision';
import type { CodeProgram } from '../../embeddedCode/program';
import { codeOffset } from '../../embeddedSource/sourceMap';
import type { DocumentSnapshots } from '../../refreshFunctions/documents';
import type { FunctionTargets } from '../../refreshFunctions/target';
import type { ZshFileHydration } from '../../zshHydrator';

export type CursorRequest = {
  readonly documents: DocumentSnapshots;
  readonly document: TextDocument;
  readonly offset: number;
  readonly programs?: readonly CodeProgram[];
};

type ProgramPosition = {
  readonly program: CodeProgram | undefined;
  readonly offset: number;
};

function deepestProgram({
  root,
  offset,
  programs,
}: {
  readonly root: ZshFileHydration;
  readonly offset: number;
  readonly programs: readonly CodeProgram[];
}): ProgramPosition {
  return programs.reduce<ProgramPosition>(
    (previous, candidate) => {
      if (
        candidate.document.root !== root ||
        (previous.program && candidate.depth <= previous.program.depth)
      ) {
        return previous;
      }

      const mapped = codeOffset(candidate.embedding.positions.root, offset);

      return mapped === null ? previous : { program: candidate, offset: mapped };
    },
    { program: undefined, offset },
  );
}

export type CursorSource = {
  readonly file: ZshFileHydration;
  readonly content: string;
  readonly offset: number;
  readonly program?: CodeProgram;
  readonly documentTargets?: FunctionTargets;
};

export function sourceAt({
  documents,
  document,
  offset,
  programs = [],
}: CursorRequest): CursorSource | null {
  const cached = documents.get(document.uri);

  if (
    !cached ||
    !sameDocumentRevision(cached.revision, {
      version: document.version,
      content: document.getText(),
    })
  ) {
    return null;
  }

  const scoped = deepestProgram({ root: cached.file, offset, programs });

  return {
    file: scoped.program?.document.parsed ?? cached.file,
    content: scoped.program?.embedding.decoded.literal.text ?? cached.revision.content,
    offset: scoped.offset,
    ...(scoped.program ? { program: scoped.program } : {}),
    ...(cached.kind === 'local' ? { documentTargets: cached.targets } : {}),
  };
}
