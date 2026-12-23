import type { FuncArg } from "../../getFunctions/type";
import type { FunctionTarget } from "../../refreshFunctions/target";

export function argumentByName(
	target: Pick<FunctionTarget, "info">,
	name: string | null,
): FuncArg | null {
	if (name === null) {
		return null;
	}

	return (
		target.info.args.find((arg) =>
			arg.isNamed
				? arg.name === name
				: name === "@" || name === "*"
					? arg.name === name
					: arg.position === Number(name),
		) ?? null
	);
}
