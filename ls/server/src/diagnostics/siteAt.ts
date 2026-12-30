import { classMethodAt } from '../zshHydrator/classMethodAt';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import { locate } from '../zshParser/astTraversal/query';
import type { Site } from './moveTypes';

export function siteAt(file: Pick<ZshFileHydration, 'indexes'>, offset: number): Site | null {
  const location = locate(file.indexes.query, offset);

  if (location?.kind !== 'syntax') {
    return null;
  }

  const scope = location.path.findLast((node) => node.kind === 'functionDefinition') ?? null;
  const method = classMethodAt({ classes: file.indexes.classes, scope, offset });

  return {
    lists: location.path.filter((node) => node.kind === 'list'),
    scope: method?.source.declaration ?? scope,
  };
}
