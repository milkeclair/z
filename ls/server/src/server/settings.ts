export type ServerSettings = {
  readonly zPath: string;
  readonly shouldShowPrivateFunctions: boolean;
};

type SettingsFormat = 'section' | 'notification';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** LSP設定の入れ子を、サーバーが使用する検証済みの設定値へ変換する。 */
export function readSettings(value: unknown, format: SettingsFormat = 'section'): ServerSettings {
  const incoming = isRecord(value) ? value : null;
  const rawSection = format === 'notification' ? incoming?.['z-ls'] : incoming;
  const section = isRecord(rawSection) ? rawSection : null;

  const rawCompletion = section?.completion;
  const completion = isRecord(rawCompletion) ? rawCompletion : null;
  const configuredPath = section?.zPath;
  const configuredVisibility = completion?.showPrivateFunctions;

  return {
    zPath: typeof configuredPath === 'string' ? configuredPath : '~/.z',
    shouldShowPrivateFunctions:
      typeof configuredVisibility === 'boolean' ? configuredVisibility : false,
  };
}
