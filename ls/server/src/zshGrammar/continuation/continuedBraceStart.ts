import { skipLineContinuations } from './lineContinuations';

/** 二重引用の `$\\\n{` はパラメータ展開ではなく、ドル記号と行継続が取り除かれる。 */
export function continuedBraceStart(raw: string, index: number): number | null {
  if (raw[index] !== '$') {
    return null;
  }

  const brace = skipLineContinuations(raw, index + 1);

  return brace > index + 1 && raw[brace] === '{' ? brace : null;
}
