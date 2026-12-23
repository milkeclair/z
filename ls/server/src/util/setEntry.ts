import { castDraft } from "immer";
import { produce } from "./collections";

export function setEntry<Key, Value>({
	map,
	key,
	value,
}: {
	readonly map: ReadonlyMap<Key, Value>;
	readonly key: Key;
	readonly value: Value;
}): ReadonlyMap<Key, Value> {
	return produce(map, (draft) => {
		draft.set(castDraft(key), castDraft(value));
	});
}
