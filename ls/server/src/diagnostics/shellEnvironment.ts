export type SymbolTables = {
  readonly commands: ReadonlySet<string>;
  readonly builtins: ReadonlySet<string>;
  readonly aliases: ReadonlySet<string>;
  readonly functions: ReadonlySet<string>;
  readonly globalAliases: ReadonlySet<string>;
  readonly suffixAliases: ReadonlySet<string>;
};

export type ShellEnvironment =
  | {
      readonly kind: 'available';
      readonly symbols: SymbolTables;
      readonly functionSources?: ReadonlyMap<string, string>;
      readonly commandBuiltins: boolean;
    }
  | {
      readonly kind: 'unavailable';
      readonly reason: 'not-started' | 'spawn' | 'timeout' | 'output-limit' | 'invalid-output';
    };

export function emptyShellEnvironment(): ShellEnvironment {
  return { kind: 'unavailable', reason: 'not-started' };
}
