import { literalWord } from '../shellSemantics/literalWord';
import type { SimpleCommandSyntax } from '../zshParser/ast';

const BUILTINS: ReadonlyMap<string, readonly string[]> = new Map([
  ['zsh/datetime', ['strftime']],
  ['zsh/net/tcp', ['ztcp']],
  ['zsh/system', ['syserror', 'sysopen', 'sysread', 'sysseek', 'syswrite', 'zsystem']],
  ['zsh/zpty', ['zpty']],
  ['zsh/zselect', ['zselect']],
]);

type ModuleRequest = {
  readonly options: ReadonlySet<string>;
  readonly modules: readonly string[];
};

/** オプションの終端を解釈し、残りのモジュール引数と分ける。 */
function moduleRequest(values: readonly string[]): ModuleRequest {
  const options = new Set<string>();
  const cursor = { index: 0 };

  while (values[cursor.index]?.startsWith('-')) {
    const option = values[cursor.index];

    cursor.index += 1;

    if (option === '--') {
      break;
    }

    for (const flag of option.slice(1)) {
      options.add(flag);
    }
  }

  const modules = values.slice(cursor.index);

  return { options, modules };
}

/** 指定順の機能追加・削除を処理して、最後に有効な組み込みを返す。 */
function featureBuiltins(features: readonly string[]): readonly string[] {
  const builtins = new Set<string>();

  for (const feature of features) {
    const prefix = ['b:', '+b:', '-b:'].find((candidate) => feature.startsWith(candidate));

    if (!prefix) {
      continue;
    }

    const builtin = feature.slice(prefix.length);

    if (prefix === '-b:') {
      builtins.delete(builtin);
    } else {
      builtins.add(builtin);
    }
  }

  return [...builtins];
}

export function moduleBuiltins(
  syntax: Pick<SimpleCommandSyntax, 'precommandModifiers' | 'arguments'>,
): readonly string[] {
  if (
    syntax.precommandModifiers.some(
      (modifier) =>
        modifier.type === 'command' &&
        modifier.options.some((option) => option.name.includes('v') || option.name.includes('V')),
    )
  ) {
    return [];
  }

  const values = syntax.arguments.map((word) => literalWord(word));

  if (!values.every((value): value is string => value !== null)) {
    return [];
  }

  const { options, modules } = moduleRequest(values);

  if (!modules.length) {
    return [];
  }

  if (options.has('F')) {
    if ([...options].some((flag) => !'Fa'.includes(flag))) {
      return [];
    }

    return featureBuiltins(modules.slice(1));
  }

  if (options.has('a')) {
    if ([...options].some((flag) => !'abi'.includes(flag))) {
      return [];
    }

    return modules.length > 1 ? modules.slice(1) : modules;
  }

  if ([...options].some((flag) => !'is'.includes(flag))) {
    return [];
  }

  return modules.flatMap((module) => BUILTINS.get(module) ?? []);
}
