import type {
	ListItemNode,
	SimpleCommandNode,
} from "../../../src/zshParser/ast";
import { commandFromItem } from "./commandFromItem";

export function itemCommand(item: ListItemNode | undefined): SimpleCommandNode {
	const command = commandFromItem(item);

	if (command.kind !== "simpleCommand") {
		throw new Error(`simpleCommandではありません: ${command.kind}`);
	} else {
		return command;
	}
}
