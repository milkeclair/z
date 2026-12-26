import type { WordNode } from '../../ast';
import type { Token } from '../../lexer';
import { compositeWord } from './composite';
import { createWordParts } from './part';

function singleWord(token: Token): WordNode {
  const quoteKind = token.kind === 'word' ? token.quoteKind : 'none';

  return {
    kind: 'word',
    range: token.range,
    raw: token.value,
    quoteKind,
    parts: createWordParts({ source: { text: token.value, range: token.range } }),
  };
}

/** 単語を構成する字句から構文ノードだけを組み立て、置換の本体は読まない。 */
export function createWordNode(input: Token | readonly Token[]): WordNode {
  if ('kind' in input) {
    return singleWord(input);
  }

  return input.length === 1 ? singleWord(input[0]) : compositeWord(input);
}
