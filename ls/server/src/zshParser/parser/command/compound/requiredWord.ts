import type { WordNode } from '../../../ast';
import { startsWord } from '../../boundary/wordStart';
import type { ReadWord } from '../../readers';
import { tokenCursor } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import type { NodeResult, ReadInput } from '../../state/types';

/** 必須の単語を読み、不足している場合は現在の字句を消費せず診断を追加する。 */
export function readRequiredWord({
  startState,
  readWord,
  message,
}: ReadInput<{
  readonly readWord: ReadWord;
  readonly message: string;
}>): NodeResult<WordNode | null> {
  if (startsWord(startState.source.tokens, startState.index)) {
    return readWord(startState);
  }

  return {
    node: null,
    nextState: addDiagnostic({
      parseState: startState,
      kind: 'unexpectedToken',
      message,
      tokens: [tokenCursor(startState).token],
    }),
  };
}
