import type { CompletionItem } from 'vscode-languageserver/node';
import type { CodeProgram } from '../embeddedCode/program';
import { markdownContent } from '../protocol/markdown';
import type { FunctionSnapshot } from '../refreshFunctions/main';
import { functionMarkdown } from './functionDoc';
import type { CompletionReference } from './type';

function completionReference(value: unknown): CompletionReference | null {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('uri' in value) ||
    typeof value.uri !== 'string' ||
    !('name' in value) ||
    typeof value.name !== 'string' ||
    !('offset' in value) ||
    typeof value.offset !== 'number' ||
    !Number.isSafeInteger(value.offset) ||
    value.offset < 0
  ) {
    return null;
  }

  return {
    uri: value.uri,
    name: value.name,
    offset: value.offset,
    ...('local' in value && value.local === true ? { local: true } : {}),
  };
}

export function zCompletionResolve(
  result: CompletionItem,
  {
    snapshot,
    programsFor = () => [],
  }: {
    readonly snapshot: Pick<FunctionSnapshot, 'documents' | 'targets'>;
    readonly programsFor?: (uri: string) => readonly CodeProgram[];
  },
): CompletionItem {
  const reference = completionReference(result.data);

  if (!reference) {
    return result;
  }

  const { name, uri, offset, local } = reference;
  const document = local ? snapshot.documents.get(uri) : undefined;
  const candidates = local
    ? [
        ...(document?.kind === 'local' ? (document.targets.get(name) ?? []) : []),
        ...programsFor(uri).flatMap((program) => program.scope.targets.get(name) ?? []),
      ].filter((target) => target.location.uri === uri)
    : snapshot.targets.get(name)?.filter((target) => target.location.uri === uri);

  const target =
    candidates?.find((candidate) => candidate.location.range.start.offset === offset) ??
    (local ? undefined : candidates?.[0]);

  if (!target) {
    return result;
  }

  return {
    ...result,
    detail: `${target.location.displayPath}:${target.location.range.start.line + 1}`,
    documentation: markdownContent(functionMarkdown(target.name, target.info)),
  };
}
