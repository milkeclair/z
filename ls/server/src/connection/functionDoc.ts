import type { FuncArg } from "../getFunctions/type";

/** コード型と許可値を、関数コメントと同じ形式で表示する。 */
export function argumentType(arg: Pick<FuncArg, "annotation">): string {
	if (arg.annotation.valueType !== "code") {
		return "";
	}

	const values = (arg.annotation.literalValues ?? []).map(
		(value) =>
			"'" + value.replaceAll("\\", "\\\\").replaceAll("'", "\\'") + "'",
	);

	return "[" + ["code", ...values].join(" | ") + "]";
}
