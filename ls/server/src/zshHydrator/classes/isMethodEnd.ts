import type { ClassDirective } from './capture';

export function isMethodEnd(directive: ClassDirective, depth: number): boolean {
  return (
    directive.position.depth === depth &&
    directive.position.standalone &&
    directive.name === 'z.cls.method.defined' &&
    directive.args.length === 0
  );
}
