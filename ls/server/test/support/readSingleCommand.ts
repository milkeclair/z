import type { ReadCommand } from '../../src/zshParser/parser/readers';

/** リストの読取りに渡す、単一字句だけをコマンドとして消費するテスト用reader。 */
export const readSingleCommand: ReadCommand = (commandStart) => {
  const token = commandStart.source.tokens[commandStart.index];

  if (!token || token.kind === 'eof') {
    throw new Error('fixtureのコマンド字句がありません');
  }

  return {
    node: { kind: 'unknown', reason: 'unknownCommand', range: token.range },
    nextState: { ...commandStart, index: commandStart.index + 1 },
  };
};
