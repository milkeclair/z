import fs from 'node:fs';
import path from 'node:path';
import type { CommandDispatch } from '../shellSemantics/commandDispatch';
import type { ResolutionContext } from './resolutionContext';

/** 相対パスは実行時の作業ディレクトリが変わり得るため、存在しない場合も保留する。 */
function isExecutablePath(name: string, projectRoot: string): boolean | null {
  const absolute = path.isAbsolute(name);

  if (!absolute && !projectRoot) {
    return null;
  }

  const filename = absolute ? name : path.resolve(projectRoot, name);

  try {
    if (!fs.statSync(filename).isFile()) {
      return absolute ? false : null;
    }

    fs.accessSync(filename, fs.constants.X_OK);

    return true;
  } catch {
    return absolute ? false : null;
  }
}

export function isKnownCommand({
  name,
  dispatch,
  context,
}: {
  readonly name: string;
  readonly dispatch: CommandDispatch;
  readonly context: ResolutionContext;
}): boolean | null {
  const { declarations, environment, projectRoot } = context;

  if (environment.kind !== 'available') {
    return null;
  }

  const knownBuiltin = environment.symbols.builtins.has(name) || declarations.builtins.has(name);

  if (dispatch.mode === 'builtin') {
    return knownBuiltin;
  }

  if (dispatch.defaultPath) {
    return null;
  }

  const allowsFunction = dispatch.mode === 'default';

  if (allowsFunction && environment.symbols.functions.has(name)) {
    return true;
  }

  if (name.includes('/')) {
    return isExecutablePath(name, projectRoot);
  }

  return (
    environment.symbols.commands.has(name) ||
    ((allowsFunction || environment.commandBuiltins) && knownBuiltin) ||
    (allowsFunction && declarations.autoloads.has(name))
  );
}
