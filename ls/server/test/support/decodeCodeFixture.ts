import { decodeLiteral } from '../../src/embeddedSource/literal';

/** 静的なcode=引数を実際に復号し、接頭辞を取り除いた位置対応を保持する。 */
export function decodeCodeFixture(
  word: Parameters<typeof decodeLiteral>[0],
  mode: Parameters<typeof decodeLiteral>[1] = 'complete',
) {
  const prefix = 'code=';
  const decoded = decodeLiteral(word, mode);

  if (!decoded?.text.startsWith(prefix)) {
    throw new Error('static code= argument required');
  }

  return {
    ...decoded,
    text: decoded.text.slice(prefix.length),
    spans: decoded.spans.slice(prefix.length),
  };
}
