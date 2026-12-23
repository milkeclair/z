import { expect } from "vitest";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { ZshHydrator } from "../../src/zshHydrator";
import { EmptyZshHydrator } from "../../src/zshHydrator/emptyZshHydrator";
import { refreshZshHydrator } from "../../src/zshHydrator/hydrator";

export function parity(
	docState: ZshHydrator,
	documents: readonly TextDocument[] = [],
) {
	const fresh = refreshZshHydrator({
		previous: EmptyZshHydrator,
		projectRoot: docState.projectRoot,
		documents,
		options: docState.options,
	});

	expect([...docState.files.keys()]).toEqual([...fresh.files.keys()]);
	expect([...docState.diskPaths].toSorted()).toEqual(
		[...fresh.diskPaths].toSorted(),
	);

	for (const [filename, entry] of docState.files) {
		expect(entry).toEqual(fresh.files.get(filename));
	}
}
