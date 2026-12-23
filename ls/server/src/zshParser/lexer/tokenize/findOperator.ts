import type { OperatorDefinition } from "../character";
import { Operators } from "../character/operators";
import type { Cursor } from "../cursor";
import { startsWith } from "../cursor/startsWith";

export function findOperator(cursor: Cursor): OperatorDefinition | null {
	return (
		Operators.find((operator) => startsWith(cursor, operator.value)) ?? null
	);
}
