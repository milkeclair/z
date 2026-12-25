import { produce } from '../util/collections';
import { again, done, loop } from '../util/loop';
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

function parseShellEnvironment(output: string): ShellEnvironment {
  const marker = `__ZLS_ENV_V1__${String.fromCharCode(0)}`;
  const start = output.indexOf(marker);

  if (start < 0) {
    return { kind: 'unavailable', reason: 'invalid-output' };
  }

  const words = output.slice(start + marker.length).split(String.fromCharCode(0));
  const initial: {
    readonly tables: SymbolTables;
    readonly valid: boolean;
    readonly commandBuiltins: boolean;
  } = {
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
  const parsed = produce(initial, (draft) => {
    loop<number, void>(0, (index) => {
      const kind = words[index];

      if (kind === '__ZLS_ENV_END__') {
        draft.valid = true;

        return done(undefined);
      }

      const name = words[index + 1];
      if (!name) {
        return done(undefined);
      }

      if (kind === 'option' && name === 'command-builtins') {
        draft.commandBuiltins = true;

        return again(index + 2);
      }

      const table = Object.hasOwn(TABLE_NAMES, kind) ? TABLE_NAMES[kind] : undefined;
      if (!table) {
        return done(undefined);
      }

      draft.tables[table].add(name);

      return again(index + 2);
    });
  });

  return parsed.valid
    ? { symbols: parsed.tables, kind: 'available', commandBuiltins: parsed.commandBuiltins }
    : { kind: 'unavailable', reason: 'invalid-output' };
}

export const ShellEnvironmentProtocol = {
  query,
  parse: parseShellEnvironment,
};
