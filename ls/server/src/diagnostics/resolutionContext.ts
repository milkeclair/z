import type { ClassFileHydration } from '../zshHydrator/contracts';
import type { Declarations } from './declarations';
import type { ShellEnvironment } from './shellEnvironment';

export type ResolutionContext = {
  readonly classFiles?: readonly ClassFileHydration[];
  readonly declarations: Declarations;
  readonly environment: ShellEnvironment;
  readonly projectRoot: string;
};
