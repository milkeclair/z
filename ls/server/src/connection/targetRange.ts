import { codeRange } from "../embeddedCode/codeRange";
import type { FunctionTarget } from "../refreshFunctions/target";
/** 埋め込みコードの定義位置を元の文書へ戻す。 */
export function targetRange(
	target: Pick<FunctionTarget, "source" | "location">,
) {
	return target.source
		? codeRange(target.source, target.location.nameNode.range)
		: target.location.nameNode.range;
}
