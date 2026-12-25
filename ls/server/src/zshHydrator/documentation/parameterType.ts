import { horizontalWhitespaceEnd } from '../../util/horizontalWhitespaceEnd';
import { again, done, loop } from '../../util/loop';
import { pushStack, type Stack, stackValues } from '../../util/stack';
import { parseLiteralChoice } from './literalChoice';

type CodeTypeAnnotation = {
  readonly end: number;
  readonly literalValues: readonly string[];
};

type ChoiceProgress = {
  readonly offset: number;
  readonly values: Stack<string> | null;
};

const CodePrefix = '[code';

/** code型と許可値を読み、閉じ角括弧の次の位置を返す。 */
export function parseCodeType(text: string, start: number): CodeTypeAnnotation | null {
  if (!text.startsWith(CodePrefix, start)) {
    return null;
  }

  return loop<ChoiceProgress, CodeTypeAnnotation | null>(
    { offset: start + CodePrefix.length, values: null },
    ({ offset, values }) => {
      const next = horizontalWhitespaceEnd(text, offset);

      switch (text[next]) {
        case ']':
          return done({
            end: next + 1,
            literalValues: Array.from(stackValues(values)).toReversed(),
          });
        case '|': {
          const choice = parseLiteralChoice(text, horizontalWhitespaceEnd(text, next + 1));

          return choice
            ? again({ offset: choice.end, values: pushStack(choice.value, values) })
            : done(null);
        }
        default:
          return done(null);
      }
    },
  );
}
