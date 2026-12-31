import type { HoverParams } from 'vscode-languageserver/node';
import { markdownContent } from '../protocol/markdown';
import { zArgumentHover } from './argumentHover';
import { cursorAt } from './ast/cursor';
import { functionAt } from './ast/functionContext';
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

  const match = functionAt({ projectTargets: snapshot.targets, cursor, role: 'name' });

  if (match) {
    return {
      contents: markdownContent(functionMarkdown(match.name, match.info)),
    };
  }

  return zArgumentHover(snapshot.targets, cursor);
}
