import type { ClassInstance } from '../zshHydrator/contracts';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { Move, OwnerBinding, Scope, Site } from './moveTypes';
import { siteAt } from './siteAt';

function syntacticScope(instance: Pick<ClassInstance, 'scope'>): Scope {
  return instance.scope.kind === 'file' ? null : instance.scope.declaration;
}

function visibleInstances({
  file,
  site,
  offset,
  binding,
}: {
  readonly file: ZshFileHydration;
  readonly site: Site;
  readonly offset: number;
  readonly binding: string;
}): readonly ClassInstance[] {
  return file.indexes.classes.instances.filter((instance) => {
    if (
      instance.name !== binding ||
      syntacticScope(instance) !== site.scope ||
      instance.source.declaration.range.end.offset > offset
    ) {
      return false;
    }

    const list = siteAt(file, instance.source.declaration.range.start.offset)?.lists.at(-1);

    return list !== undefined && site.lists.includes(list);
  });
}

/** 同じ構文スコープから見える束縛と、先行する移動をソース順で直前の参照に対応付ける。 */
export function ownerAt({
  file,
  binding,
  offset,
  moves,
}: {
  readonly file: ZshFileHydration;
  readonly binding: string;
  readonly offset: number;
  readonly moves: readonly Move[];
}): OwnerBinding | null {
  const site = hasBinding({ file, binding, moves }) ? siteAt(file, offset) : null;

  if (!site) {
    return null;
  }

  for (const event of moves.toReversed()) {
    if (!appliesToBinding({ event, site, binding, offset })) {
      continue;
    }

    if (site.lists.includes(event.position.list)) {
      return {
        instance: event.instance,
        className: event.className,
        lifetime: event.from === binding ? 'moved' : 'owner',
      };
    }

    if (isAfterBranch({ branch: event.position.conditional, site, offset })) {
      return {
        instance: event.instance,
        className: event.className,
        lifetime: event.from === binding ? 'maybe-moved' : 'maybe-uninitialized',
      };
    }
  }

  return uniqueOwner(visibleInstances({ file, site, offset, binding }));
}

function isAfterBranch({
  branch,
  site,
  offset,
}: {
  readonly branch: Move['position']['conditional'];
  readonly site: Site;
  readonly offset: number;
}) {
  return branch && branch.offset <= offset && site.lists.includes(branch.list);
}

function uniqueOwner(candidates: readonly ClassInstance[]): OwnerBinding | null {
  const [instance] = candidates;

  return candidates.length === 1
    ? { instance, className: instance.className, lifetime: 'owner' }
    : null;
}

function hasBinding({
  file,
  binding,
  moves,
}: {
  readonly file: Pick<ZshFileHydration, 'indexes'>;
  readonly binding: string;
  readonly moves: readonly Move[];
}) {
  return (
    file.indexes.classes.instances.some((instance) => instance.name === binding) ||
    moves.some((move) => move.to === binding || move.from === binding)
  );
}

function appliesToBinding({
  event,
  site,
  binding,
  offset,
}: {
  readonly event: Pick<Move, 'position' | 'from' | 'to'>;
  readonly site: Site;
  readonly binding: string;
  readonly offset: number;
}) {
  return (
    event.position.offset <= offset &&
    event.position.scope === site.scope &&
    (event.from === binding || event.to === binding)
  );
}
