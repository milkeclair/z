type Spelling =
  { readonly raw: string } | { readonly kind: 'stringLiteral'; readonly value: string };

/** 単語の各構文ノードが保持する表記からrawを復元する。 */
export function wordSpelling(parts: readonly Spelling[]): string {
  return parts.map(partRaw).join('');
}

function partRaw(part: Spelling): string {
  if (!('raw' in part)) {
    return part.value;
  } else {
    return part.raw;
  }
}
