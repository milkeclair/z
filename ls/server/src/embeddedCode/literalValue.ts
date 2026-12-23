import type { DecodedLiteral } from "./literal";

/** 元ソースとの位置対応を保ちながら、復号済みの名前付き引数から接頭辞を取り除く。 */
export function literalValue(
	source: DecodedLiteral,
	prefix: number,
): DecodedLiteral {
	return {
		...source,
		text: source.text.slice(prefix),
		spans: source.spans.slice(prefix),
	};
}
