import { skipLineContinuations } from './continuation/lineContinuations';

/** 単語末尾の非エスケープのドル記号と、後続する行継続を判定する。 */
export function activeDollarSuffix(raw: string): boolean {
  if (!raw.endsWith('$') && !raw.endsWith('\\\n')) {
    return false;
  }

  const dollar = raw.lastIndexOf('$');

  if (dollar < 0 || skipLineContinuations(raw, dollar + 1) !== raw.length) {
    return false;
  }

  const backslashes = raw.slice(0, dollar).match(/\\+$/u)?.[0].length ?? 0;

  return backslashes % 2 === 0;
}
