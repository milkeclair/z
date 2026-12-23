import { castDraft } from "immer";
import { produce } from "./collections";

export function deleteValue<Value>(
	set: ReadonlySet<Value>,
	value: Value,
): ReadonlySet<Value> {
	return produce(set, (draft) => {
		draft.delete(castDraft(value));
	});
}
