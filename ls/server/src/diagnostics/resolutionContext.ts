import type { Declarations } from './declarations';
import type { ShellEnvironment } from './shellEnvironment';

export type ResolutionContext = {
  readonly declarations: Declarations;
  readonly environment: ShellEnvironment;
  readonly projectRoot: string;
};
