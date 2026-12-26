import type { PrecommandModifierNode } from '../zshParser/ast';

export type CommandDispatch = {
  readonly mode: 'default' | 'builtin' | 'command';
  readonly inspect: boolean;
  readonly defaultPath: boolean;
};

/** コマンドを解決する方式と、照会・既定PATHの指定を一緒に判定する。 */
export function commandDispatch(modifiers: readonly PrecommandModifierNode[]): CommandDispatch {
  const initial: CommandDispatch = { mode: 'default', inspect: false, defaultPath: false };

  return modifiers.reduce((dispatch, modifier) => {
    if (modifier.type === 'builtin') {
      return { mode: 'builtin', inspect: dispatch.inspect, defaultPath: dispatch.defaultPath };
    }

    if (modifier.type !== 'command') {
      return dispatch;
    }

    return {
      mode: dispatch.mode === 'builtin' ? 'builtin' : 'command',
      inspect:
        dispatch.inspect ||
        modifier.options.some((option) => option.name.includes('v') || option.name.includes('V')),
      defaultPath:
        dispatch.defaultPath || modifier.options.some((option) => option.name.includes('p')),
    };
  }, initial);
}
