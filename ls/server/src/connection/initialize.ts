import { Func } from '../getFunctions/type';
import { refreshFunctionSnapshot, type FunctionSnapshot } from '../refreshFunctions/main';
import { serverCapability } from '../serverCapability/main';
import { InitializeParams } from '../vscode_type';
import {
  libraryRootFromSettings,
  projectRootFromSettings,
  workspaceProjectRoot,
} from './projectRoot';

export type ZLsSettings = {
  readonly zPath: string;
  readonly completion: {
    showPrivateFunctions: boolean;
  };
};

const DEFAULT_Z_PATH = '~/.z';
const DEFAULT_SHOW_PRIVATE_FUNCTIONS = false;

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readObject(value: unknown, key: string): UnknownRecord {
  if (!isRecord(value)) {
    return {};
  }

  const child = value[key];

  return isRecord(child) ? child : {};
}

function readString(value: unknown, key: string, defaultValue: string): string {
  if (!isRecord(value)) {
    return defaultValue;
  }

  const child = value[key];

  return typeof child === 'string' ? child : defaultValue;
}

function readBoolean(value: unknown, key: string, defaultValue: boolean): boolean {
  if (!isRecord(value)) {
    return defaultValue;
  }

  const child = value[key];

  return typeof child === 'boolean' ? child : defaultValue;
}

export function zSettingsFromInitializationOptions(value: unknown): ZLsSettings {
  const completion = readObject(value, 'completion');

  return {
    zPath: readString(value, 'zPath', DEFAULT_Z_PATH),
    completion: {
      showPrivateFunctions: readBoolean(
        completion,
        'showPrivateFunctions',
        DEFAULT_SHOW_PRIVATE_FUNCTIONS,
      ),
    },
  };
}

export function zSettingsFromConfigurationNotification(value: unknown): ZLsSettings {
  if (!isRecord(value)) {
    return zSettingsFromInitializationOptions({});
  }

  return zSettingsFromInitializationOptions(value['z-ls']);
}

export function zInitialize(params: InitializeParams): {
  readonly projectRoot: string;
  readonly workspaceRoot: string;
  readonly libraryRoot: string;
  readonly snapshot: FunctionSnapshot;
  readonly functions: readonly Func[];
  readonly settings: ZLsSettings;
  readonly serverCapabilities: ReturnType<typeof serverCapability>;
} {
  const settings = zSettingsFromInitializationOptions(params.initializationOptions);
  const workspaceRoot = workspaceProjectRoot(params);
  const projectRoot = projectRootFromSettings(workspaceRoot, settings.zPath);
  const libraryRoot = libraryRootFromSettings(workspaceRoot, settings.zPath);
  const snapshot = refreshFunctionSnapshot({ projectRoot, libraryRoot, documents: [] });

  return {
    projectRoot,
    workspaceRoot,
    libraryRoot,
    snapshot,
    functions: snapshot.functions,
    settings: settings,
    serverCapabilities: serverCapability(),
  };
}
