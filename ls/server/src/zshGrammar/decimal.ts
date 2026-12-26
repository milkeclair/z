import { textWhileEnd } from '../util/textWhileEnd';
import { continuedTextEnd } from './continuation/continuedTextEnd';

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

/** 10進数字列の終端を読む。開始位置が数字でない場合はnull。 */
export function readDecimal(
  text: string,
  {
    start = 0,
    skipContinuations = false,
  }: {
    readonly start?: number;
    readonly skipContinuations?: boolean;
  } = {},
): number | null {
  if (!isDigit(text[start] ?? '')) {
    return null;
  }

  const end = skipContinuations
    ? continuedTextEnd({ text, start }, isDigit)
    : textWhileEnd({ text, start }, isDigit);

  return end;
}
