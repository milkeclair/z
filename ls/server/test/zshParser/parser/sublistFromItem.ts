import type { ListItemNode, SublistNode } from "../../../src/zshParser/ast";

export function sublistFromItem(item: ListItemNode | undefined): SublistNode {
	if (!item) {
		throw new Error("listItemがありません");
	} else if (item.sublist.kind !== "sublist") {
		throw new Error(`sublistではありません: ${item.sublist.kind}`);
	} else {
		return item.sublist;
	}
}
