import { textWhileEnd } from '../util/textWhileEnd';

function isStart(char: string): boolean {
  return char === '_' || (char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z');
}

function isPart(char: string): boolean {
  return isStart(char) || (char >= '0' && char <= '9');
}

/** ASCII変数名の終端を読む。開始位置が変数名の先頭にならなければnull。 */
export function readVariableName(text: string, start = 0): number | null {
  return isStart(text[start] ?? '') ? textWhileEnd({ text, start: start + 1 }, isPart) : null;
}
