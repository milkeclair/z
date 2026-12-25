import type { InitializeParams } from 'vscode-languageserver/node';
import { type FunctionSnapshot, refreshFunctionSnapshot } from '../refreshFunctions/main';
import { serverCapability } from './capability';
import { projectRootFromSettings, workspaceProjectRoot } from './projectRoot';

import { readSettings, type ZLsSettings } from './settings';

export function zInitialize(params: InitializeParams): {
  readonly workspaceRoot: string;
  readonly snapshot: FunctionSnapshot;
  readonly settings: ZLsSettings;
  readonly serverCapabilities: ReturnType<typeof serverCapability>;
} {
  const settings = readSettings(params.initializationOptions);
  const workspaceRoot = workspaceProjectRoot(params);
  const projectRoot = projectRootFromSettings(workspaceRoot, settings.zPath);
  const snapshot = refreshFunctionSnapshot({ projectRoot, documents: [] });

  return {
    workspaceRoot,
    snapshot,
    settings: settings,
    serverCapabilities: serverCapability(),
  };
}
