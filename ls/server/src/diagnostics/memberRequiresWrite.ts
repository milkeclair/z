import type { ClassCommandTarget } from './memberTarget';

export function memberRequiresWrite(target: ClassCommandTarget): boolean {
  return (
    target.operation === 'set' ||
    (target.member.kind === 'classMethod' && target.member.access === 'write')
  );
}
