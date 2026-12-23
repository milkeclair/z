import { again } from "../../../util/again";
import { done } from "../../../util/done";
import { loop } from "../../../util/loop";
import { Empty } from "./empty";
import { isNamePart } from "./isNamePart";

export function readNameEnd({
	value,
	index,
	max,
}: {
	readonly value: string;
	readonly index: number;
	readonly max: number;
}): number {
	return loop(index, (cursor) =>
		cursor < max && isNamePart(value[cursor] ?? Empty)
			? again(cursor + 1)
			: done(cursor),
	);
}
