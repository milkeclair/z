import type { FuncArg } from "../../getFunctions/type";
import type { FunctionTarget } from "../../refreshFunctions/target";
import { aliasArgument } from "./aliasArgument";
import { argumentByName } from "./argumentByName";
import type { Cursor } from "./cursor";
import { inside } from "./inside";
import { parameterName } from "./parameterName";

export function parameterArgument(
	target: FunctionTarget,
	cursor: Cursor,
): FuncArg | null {
	for (const node of cursor.position.path.toReversed()) {
		if (!inside(node.range, cursor.position.offset)) {
			continue;
		}

		if (node.kind === "parameterExpansion") {
			const direct = argumentByName(target, parameterName(node.raw));

			if (direct) {
				return direct;
			}

			const name =
				node.raw[1] === "{" && node.raw.endsWith("}")
					? node.raw.slice(2, -1)
					: "";
			const identifier =
				name.length > 0 &&
				[...name].every(
					(char, index) =>
						char === "_" ||
						(char >= "a" && char <= "z") ||
						(char >= "A" && char <= "Z") ||
						(index > 0 && char >= "0" && char <= "9"),
				);

			return identifier ? aliasArgument({ target, cursor, name }) : null;
		}

		if (node.kind === "variableReference") {
			return aliasArgument({ target, cursor, name: node.name.value });
		}
	}

	return null;
}
