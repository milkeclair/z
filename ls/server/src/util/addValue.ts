import { castDraft } from "immer";
import { produce } from "./collections";

export function addValue<Value>(
	set: ReadonlySet<Value>,
	value: Value,
): ReadonlySet<Value> {
	return produce(set, (draft) => {
		draft.add(castDraft(value));
	});
}
