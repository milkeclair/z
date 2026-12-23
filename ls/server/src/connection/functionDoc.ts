import type { FuncArg } from "../getFunctions/type";

/** コード型と許可値を、関数コメントと同じ形式で表示する。 */
export function argumentType(annotation: FuncArg["annotation"]): string {
	if (annotation.valueType !== "code") {
		return "";
	}

	const values = (annotation.literalValues ?? []).map(
		(value) =>
			"'" + value.replaceAll("\\", "\\\\").replaceAll("'", "\\'") + "'",
	);

	return "[" + ["code", ...values].join(" | ") + "]";
}
