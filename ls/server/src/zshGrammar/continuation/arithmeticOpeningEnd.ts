import { skipLineContinuations } from './lineContinuations';

/** 算術展開の二つの開始括弧を読み、行継続を含めた物理終端を返す。 */
export function arithmeticOpeningEnd(text: string, start: number): number | null {
  if (text[start] !== '(') {
    return null;
  }

  const second = skipLineContinuations(text, start + 1);

  return text[second] === '(' ? second + 1 : null;
}
