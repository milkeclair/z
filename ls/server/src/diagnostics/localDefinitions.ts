import type { FunctionSnapshot } from "../refreshFunctions/main";
import { literalWord } from "../refreshFunctions/word";
import { appendItems } from "../util/appendItems";
import { collectArray } from "../util/collectArray";
import { makeMap } from "../util/makeMap";
import { makeSet } from "../util/makeSet";
import { mapValues } from "../util/mapValues";
import { setEntry } from "../util/setEntry";
import type { ZshFileHydration } from "../zshHydrator";
import type { FunctionDefinitionNode } from "../zshParser/ast";

/** 埋め込みコードやworkspace外の定義はローカルに保ち、workspaceの参照先には追加しない。 */
export function localDefinitions(
	snapshot: Pick<FunctionSnapshot, "hydrator">,
	file: ZshFileHydration,
): ReadonlyMap<string, readonly FunctionDefinitionNode[]> {
	if (snapshot.hydrator.files.get(file.origin.file) === file) {
		return new Map();
	}

	const grouped = [
		...makeSet(file.index.functions.map((entry) => entry.definition)),
	].reduce(
		(groups, definition) =>
			definition.header.names.reduce((previous, word) => {
				const name = literalWord(word);

				return name
					? setEntry({
							map: previous,
							key: name,
							value: appendItems(
								previous.get(name) ?? collectArray<FunctionDefinitionNode>(),
								definition,
							),
						})
					: previous;
			}, groups),
		makeMap<string, ReadonlyArray<FunctionDefinitionNode>>(),
	);

	return new Map(mapValues(grouped, (definitions) => definitions));
}
