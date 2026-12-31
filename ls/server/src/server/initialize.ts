import path from 'node:path';
import type { InitializeParams } from 'vscode-languageserver/node';
import { type FunctionSnapshot, refreshFunctionSnapshot } from '../refreshFunctions/main';
import { localFilePath } from '../util/localFilePath';
import { serverCapability } from './capability';
import { resolveProjectRoots } from './projectRoot';
import { readSettings, type ServerSettings } from './settings';

type ProjectInitialization = Pick<
  InitializeParams,
  'workspaceFolders' | 'initializationOptions'
> & {
  /** workspaceFoldersに未対応のクライアントから受け取る旧形式。 */
  readonly rootUri?: string | null;
  readonly rootPath?: string | null;
};

/** LSP初期化のworkspaceFoldersと旧クライアントのルート表記を解釈する。 */
function workspaceProjectRoot(params: ProjectInitialization): string {
  for (const folder of params.workspaceFolders ?? []) {
    const root = localRoot(folder.uri);

    if (root) {
      return root;
    }
  }

  return localRoot(params.rootUri) || (params.rootPath ? path.resolve(params.rootPath) : '');
}

function localRoot(uri: string | null | undefined): string {
  const file = localFilePath(uri);

  return file === null ? '' : path.resolve(file);
}

export function zInitialize(params: ProjectInitialization): {
  readonly workspaceRoot: string;
  readonly snapshot: FunctionSnapshot;
  readonly settings: ServerSettings;
  readonly serverCapabilities: ReturnType<typeof serverCapability>;
} {
  const settings = readSettings(params.initializationOptions);
  const workspaceRoot = workspaceProjectRoot(params);
  const roots = resolveProjectRoots(workspaceRoot, settings.zPath);
  const snapshot = refreshFunctionSnapshot({ ...roots, documents: [] });

  return {
    workspaceRoot,
    snapshot,
    settings,
    serverCapabilities: serverCapability(),
  };
}
