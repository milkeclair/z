import type { CommandNode, ListItemNode } from "../../../src/zshParser/ast";

export function commandFromItem(item: ListItemNode | undefined): CommandNode {
	if (!item) {
		throw new Error("listItemがありません");
	} else if (item.sublist.kind !== "sublist") {
		return item.sublist;
	} else {
		return item.sublist.first.first;
	}
}
