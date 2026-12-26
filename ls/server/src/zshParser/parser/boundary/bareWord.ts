import type { Token } from '../../lexer';

/** 予約語候補は引用されていない単語に限定し、実際の予約語集合は構文ごとの処理が決める。 */
export function bareWordText(token: Token): string | null {
  return token.kind === 'word' && token.quoteKind === 'none' ? token.value : null;
}
