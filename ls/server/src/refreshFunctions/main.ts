import type { TextDocuments } from "vscode-languageserver/node";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { Func } from "../getFunctions/type";
import type { ZshHydrator } from "../zshHydrator";
import { refreshZshHydrator } from "../zshHydrator/hydrator";
import { createFunctionSnapshot } from "./createFunctionSnapshot";
import { type DocumentSnapshots, documentSnapshots } from "./documents";
import { projectFunctions } from "./projectFunctions";
import type { FileFunctionProjections } from "./projection";
import type { FunctionTargets } from "./target";

export type FunctionSnapshot = {
	readonly hydrator: ZshHydrator;
	readonly functions: readonly Func[];
	readonly targets: FunctionTargets;
	readonly documents: DocumentSnapshots;
	readonly fileProjections: FileFunctionProjections;
};

type RefreshInput = {
	readonly projectRoot: string;
	readonly changedPaths?: readonly string[];
	readonly documents: readonly TextDocument[] | TextDocuments<TextDocument>;
};

export function refreshFunctionSnapshot({
	projectRoot,
	documents,
	changedPaths,
	previous = createFunctionSnapshot(),
}: RefreshInput & {
	readonly previous?: FunctionSnapshot;
}): FunctionSnapshot {
	const inputs = "all" in documents ? documents.all() : documents;
	const hydrator = refreshZshHydrator({
		previous: previous.hydrator,
		projectRoot,
		documents: inputs,
		changedPaths,
	});
	const open = documentSnapshots({
		documents: inputs,
		hydrator,
		previous: previous.documents,
	});

	if (previous.hydrator === hydrator && open === previous.documents) {
		return previous;
	}

	const projection = sameFunctionFiles(previous.hydrator, hydrator)
		? {
				functions: previous.functions,
				targets: previous.targets,
				fileProjections: previous.fileProjections,
			}
		: projectFunctions(hydrator, previous.fileProjections);

	return {
		hydrator,
		functions: projection.functions,
		targets: projection.targets,
		documents: open,
		fileProjections: projection.fileProjections,
	};
}

function sameFunctionFiles(
	left: Pick<ZshHydrator, "files">,
	right: Pick<ZshHydrator, "files">,
): boolean {
	const before = [...left.files.values()].filter(
		(entry) => entry.index.functions.length > 0,
	);
	const after = [...right.files.values()].filter(
		(entry) => entry.index.functions.length > 0,
	);

	return (
		before.length === after.length &&
		before.every((entry, index) => after[index] === entry)
	);
}
