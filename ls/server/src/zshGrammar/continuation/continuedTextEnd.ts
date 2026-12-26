import { again, done, loop } from '../../util/loop';
import { textWhileEnd } from '../../util/textWhileEnd';
import { skipLineContinuations } from './lineContinuations';

/** 文字列の途中の行継続を論理上無視し、末尾の物理位置を返す。 */
export function continuedTextEnd(
  input: { readonly text: string; readonly start: number },
  predicate: (char: string) => boolean,
): number {
  const { text } = input;

  return loop(textWhileEnd(input, predicate), (end) => {
    const next = skipLineContinuations(text, end);

    return next > end && next < text.length && predicate(text[next])
      ? again(textWhileEnd({ text, start: next + 1 }, predicate))
      : done(end);
  });
}
