import { type HoverParams, MarkupKind } from 'vscode-languageserver/node';
import { zArgumentHover } from './argumentHover';
import { cursorAt } from './ast/cursor';
import { targetAtName } from './ast/functionContext';
import { functionMarkdown } from './functionDoc';
import type { HoverContent, LanguageFeatureRequest } from './type';

export function zHover({
  params,
  documents,
  snapshot,
  programs,
}: LanguageFeatureRequest<HoverParams>): HoverContent | null {
  const document = documents.get(params.textDocument.uri);

  if (!document) {
    return null;
  }

  const cursor = cursorAt({
    documents: snapshot.documents,
    document,
    offset: document.offsetAt(params.position),
    programs,
  });

  if (!cursor) {
    return null;
  }

  const match = targetAtName(snapshot.targets, cursor);

  if (match) {
    return {
      contents: {
        kind: MarkupKind.Markdown,
        value: functionMarkdown(match.info.documentation, match.name, match.info.args),
      },
    };
  }

  return zArgumentHover(snapshot.targets, cursor);
}
