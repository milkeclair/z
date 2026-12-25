export type { FunctionDocumentation, FunctionParameter, ParameterDoc } from './documentation';
export type { AnalysisDiagnostics, HydratedAnalysis, ZshFileHydration } from './fileHydration';
export { createZshFileHydration } from './fileHydration';
export {
  directivesOf,
  documentationOf,
} from './hydrate';
export type { ZshHydrator } from './hydrator';
export {
  createZshHydrator,
  EmptyZshHydrator,
  refreshZshHydrator,
} from './hydrator';
