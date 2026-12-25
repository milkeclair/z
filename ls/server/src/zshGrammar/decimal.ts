import { textWhileEnd } from '../util/textWhileEnd';

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

/** 10進数字列の終端を読む。開始位置が数字でない場合はnull。 */
export function readDecimal(text: string, start = 0): number | null {
  const end = textWhileEnd({ text, start }, isDigit);

  return end > start ? end : null;
}
