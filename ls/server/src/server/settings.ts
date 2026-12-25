export type ServerSettings = {
  readonly zPath: string;
  readonly shouldShowPrivateFunctions: boolean;
};

type SettingsFormat = 'section' | 'notification';

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** LSP設定の入れ子を、サーバーが使用する検証済みの設定値へ変換する。 */
export function readSettings(value: unknown, format: SettingsFormat = 'section'): ServerSettings {
  const incoming = record(value);
  const section = format === 'notification' ? record(incoming?.['z-ls']) : incoming;
  const completion = record(section?.completion);
  const configuredPath = section?.zPath;
  const configuredVisibility = completion?.showPrivateFunctions;

  return {
    zPath: typeof configuredPath === 'string' ? configuredPath : '~/.z',
    shouldShowPrivateFunctions:
      typeof configuredVisibility === 'boolean' ? configuredVisibility : false,
  };
}
