import { numberRange } from "../../../util/numberRange";
import { Empty } from "./empty";
import { isNamePart } from "./isNamePart";
import { isNameStart } from "./isNameStart";

export function isVariableName(value: string): boolean {
	return (
		value.length > 0 && isNameStart(value[0] ?? Empty) && isNameTail(value, 1)
	);
}

function isNameTail(value: string, index: number): boolean {
	return numberRange({ start: index, end: value.length }).every((cursor) =>
		isNamePart(value[cursor]),
	);
}
