import { textWhileEnd } from '../util/textWhileEnd';
import { continuedTextEnd } from './continuation/continuedTextEnd';

function isStart(char: string): boolean {
  return char === '_' || (char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z');
}

function isPart(char: string): boolean {
  return isStart(char) || (char >= '0' && char <= '9');
}

/** ASCII変数名の物理終端を返す。行継続は有効な名前の途中にある場合のみ含める。 */
export function readVariableName(
  text: string,
  {
    start = 0,
    skipContinuations = false,
  }: {
    readonly start?: number;
    readonly skipContinuations?: boolean;
  } = {},
): number | null {
  if (!isStart(text[start] ?? '')) {
    return null;
  } else if (!skipContinuations) {
    return textWhileEnd({ text, start: start + 1 }, isPart);
  }

  return continuedTextEnd({ text, start: start + 1 }, isPart);
}
