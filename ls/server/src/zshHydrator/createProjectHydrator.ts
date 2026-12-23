import { globSync } from "glob";
import type { HydrationOptions } from "./directive";
import { hydrateDiskFile } from "./hydrateDiskFile";
import { hydrateOpenDocument } from "./hydrateOpenDocument";
import type { ZshHydrator } from "./hydrator";
import type { DocumentInput } from "./inputs";

export function createProjectHydrator({
	previous,
	projectRoot,
	documents,
	options,
}: {
	readonly options: HydrationOptions;
	readonly previous: ZshHydrator;
	readonly projectRoot: string;
	readonly documents: readonly DocumentInput[];
}): ZshHydrator {
	const diskFiles = globSync("**/*.zsh", {
		cwd: projectRoot,
		nodir: true,
		dot: true,
		ignore: ["**/.git/**", "**/node_modules/**"],
	}).toSorted();
	const diskFileSet = new Set(diskFiles);
	const documentsByPath = new Map(
		documents.map((input) => [input.relativePath, input]),
	);
	const diskEntries = diskFiles.flatMap((relativePath) => {
		const document = documentsByPath.get(relativePath);
		const entry = document
			? hydrateOpenDocument({ previous, input: document })
			: hydrateDiskFile({ previous, projectRoot, relativePath });

		return entry ? [entry] : [];
	});
	const documentOnlyEntries = documents
		.filter((document) => !diskFileSet.has(document.relativePath))
		.map((input) => hydrateOpenDocument({ previous, input }));

	const entries = [...diskEntries, ...documentOnlyEntries];

	return {
		projectRoot,
		options,
		files: new Map(entries.map((entry) => [entry.origin.file, entry])),
		diskPaths: diskFileSet,
	};
}
