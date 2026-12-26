import { again, done, loop } from '../util/loop';
import { produce } from '../util/produce';
import type { ShellEnvironment, SymbolTables } from './shellEnvironment';

const query = [
  'builtin zmodload zsh/parameter || exit 1',
  'builtin rehash',
  "builtin printf '__ZLS_ENV_V1__\\0'",
  `for zlsName in "\${(@k)commands}"; do builtin printf "command\\0%s\\0" "$zlsName"; done`,
  `for zlsName in "\${(@k)builtins}"; do builtin printf "builtin\\0%s\\0" "$zlsName"; done`,
  `for zlsName in "\${(@k)aliases}"; do builtin printf "alias\\0%s\\0" "$zlsName"; done`,
  `for zlsName in "\${(@k)galiases}"; do builtin printf "global-alias\\0%s\\0" "$zlsName"; done`,
  `for zlsName in "\${(@k)saliases}"; do builtin printf "suffix-alias\\0%s\\0" "$zlsName"; done`,
  `for zlsName in "\${(@k)functions}"; do builtin printf "function\\0%s\\0" "$zlsName"; done`,
  'if [[ -o POSIX_BUILTINS ]]; then builtin printf "option\\0command-builtins\\0"; fi',
  "builtin printf '__ZLS_ENV_END__\\0'",
].join('\n');

const TABLE_NAMES: Readonly<Record<string, keyof SymbolTables | undefined>> = {
  command: 'commands',
  builtin: 'builtins',
  alias: 'aliases',
  function: 'functions',
  'global-alias': 'globalAliases',
  'suffix-alias': 'suffixAliases',
};

type ProtocolRecords = {
  readonly tables: SymbolTables;
  readonly valid: boolean;
  readonly commandBuiltins: boolean;
};

type ProtocolRecord =
  | { readonly kind: 'end' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'commandBuiltins' }
  | { readonly kind: 'symbol'; readonly table: keyof SymbolTables; readonly name: string };

/** 状態を書き換えず、レコードの形式と登録先を判定する。 */
function recordAt(words: readonly string[], index: number): ProtocolRecord {
  const kind = words[index];

  if (kind === '__ZLS_ENV_END__') {
    return { kind: 'end' };
  }

  const name = words[index + 1];

  if (!name) {
    return { kind: 'invalid' };
  }

  if (kind === 'option' && name === 'command-builtins') {
    return { kind: 'commandBuiltins' };
  }

  const table = Object.hasOwn(TABLE_NAMES, kind) ? TABLE_NAMES[kind] : undefined;

  return table ? { kind: 'symbol', table, name } : { kind: 'invalid' };
}

/** 終端マーカーまでのレコードを読み、シンボル表とオプションに分ける。 */
function parseProtocolRecords(words: readonly string[]): ProtocolRecords {
  const initial: ProtocolRecords = {
    valid: false,
    commandBuiltins: false,
    tables: {
      commands: new Set(),
      builtins: new Set(),
      aliases: new Set(),
      functions: new Set(),
      globalAliases: new Set(),
      suffixAliases: new Set(),
    },
  };

  return produce(initial, (draft) => {
    loop<number, void>(0, (index) => {
      const record = recordAt(words, index);

      switch (record.kind) {
        case 'end':
          draft.valid = true;

          return done(undefined);
        case 'invalid':
          return done(undefined);
        case 'commandBuiltins':
          draft.commandBuiltins = true;
          break;
        case 'symbol':
          draft.tables[record.table].add(record.name);
          break;
      }

      return again(index + 2);
    });
  });
}

function parseShellEnvironment(output: string): ShellEnvironment {
  const marker = `__ZLS_ENV_V1__${String.fromCharCode(0)}`;
  const start = output.indexOf(marker);

  if (start < 0) {
    return { kind: 'unavailable', reason: 'invalid-output' };
  }

  const words = output.slice(start + marker.length).split(String.fromCharCode(0));
  const parsed = parseProtocolRecords(words);

  return parsed.valid
    ? { symbols: parsed.tables, kind: 'available', commandBuiltins: parsed.commandBuiltins }
    : { kind: 'unavailable', reason: 'invalid-output' };
}

export const ShellEnvironmentProtocol = {
  query,
  parse: parseShellEnvironment,
};
