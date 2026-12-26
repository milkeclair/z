import { closingTokenIndex } from '../../../source/closingTokenIndex';
import type { TokenTextSource } from '../../../source/tokenTextIndex';
import { dollarExpansionKind } from '../../boundary/dollarExpansionKind';

export function followingExpansionEnd(source: TokenTextSource, index: number): number | null {
  const kind = dollarExpansionKind(source.tokens, index);

  return kind ? closingTokenIndex({ source, index: index + 1, kind }) : null;
}
