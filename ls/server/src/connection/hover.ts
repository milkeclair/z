import { type HoverParams, MarkupKind } from 'vscode-languageserver/node';
import { zArgumentHover } from './argumentHover';
import { targetAtName } from './ast/context';
import { cursorAt } from './ast/cursor';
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

  const match = targetAtName(snapshot, cursor);

  if (match) {
    return {
      contents: {
        kind: MarkupKind.Markdown,
        value: functionMarkdown(
          match.target.info.documentation,
          match.target.name,
          match.target.info.args,
        ),
      },
    };
  }

  return zArgumentHover(snapshot, cursor);
}
