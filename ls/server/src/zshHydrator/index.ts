export type { ControlComment, Directive, DirectiveArgument, HydrationOptions } from './directive';
export type * from './documentation';
export type { HydratedFunction, ZshFileHydration } from './fileHydration';
export { createZshFileHydration } from './fileHydration';
export type { HydratedComment, HydratedDocBlock } from './hydrate';
export {
  directivesOf,
  documentationOf,
  hydrateAst,
  isHydratedComment,
  isHydratedDocBlock,
} from './hydrate';
export type { ZshHydrator } from './hydrator';
export {
  createZshHydrator,
  EmptyZshHydrator,
  functionsFromZshHydrator,
  refreshZshHydrator,
} from './hydrator';
