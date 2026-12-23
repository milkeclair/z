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
			return expandedParameter({ target, cursor, raw: node.raw });
		}

		if (node.kind === "variableReference") {
			return aliasArgument({ target, cursor, name: node.name.value });
		}
	}

	return null;
}

function expandedParameter({
	target,
	cursor,
	raw,
}: {
	readonly target: FunctionTarget;
	readonly cursor: Cursor;
	readonly raw: string;
}): FuncArg | null {
	const direct = argumentByName(target, parameterName(raw));

	if (direct) {
		return direct;
	}

	const name = raw[1] === "{" && raw.endsWith("}") ? raw.slice(2, -1) : "";
	const identifier = /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);

	return identifier ? aliasArgument({ target, cursor, name }) : null;
}
