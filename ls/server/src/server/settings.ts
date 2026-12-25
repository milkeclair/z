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

export function readSettings(value: unknown): ZLsSettings {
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

export function settingsFromNotification(value: unknown): ZLsSettings {
  if (!isRecord(value)) {
    return readSettings({});
  }

  return readSettings(value['z-ls']);
}
