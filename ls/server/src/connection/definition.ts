import { type DefinitionParams, Location } from 'vscode-languageserver/node';
import { protocolRange } from '../protocol/range';
import { cursorAt } from './ast/cursor';
import { functionAt } from './ast/functionContext';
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
  const match = cursor && functionAt({ projectTargets: snapshot.targets, cursor, role: 'name' });

  return match ? Location.create(match.location.uri, protocolRange(match.location.range)) : null;
}
