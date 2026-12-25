import { findAll } from '../../src/zshParser/astTraversal/findAll';

/** 単純コマンドを前提とするfixtureの不備を、利用する処理の失敗と区別する。 */
export function requireFirstCommand(ast: Parameters<typeof findAll>[0]) {
  const command = findAll(ast, 'simpleCommand')[0];

  if (!command) {
    throw new Error('fixtureに単純コマンドがありません');
  }

  return command;
}
