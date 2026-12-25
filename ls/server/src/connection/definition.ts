import { type DefinitionParams, Location } from 'vscode-languageserver/node';
import { protocolRange } from '../protocol/range';
import { targetRange } from '../refreshFunctions/target';
import { targetAtName } from './ast/context';
import { cursorAt } from './ast/cursor';
import type { LanguageFeatureRequest } from './type';

export function zDefinition({
  params,
  documents,
  snapshot,
  programs,
}: LanguageFeatureRequest<DefinitionParams>): Location | null {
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
  const match = cursor && targetAtName(snapshot, cursor);

  return match
    ? Location.create(match.target.location.uri, protocolRange(targetRange(match.target)))
    : null;
}
